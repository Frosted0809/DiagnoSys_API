using System.Text.Json;
using System.Text.Json.Serialization;
using DiagnoSys_API.Data;
using DiagnoSys_API.Enums;
using DiagnoSys_API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DiagnoSys_API.Controllers
{
    public record AskAiRequest(string Question);

    [Route("api/[controller]")]
    [ApiController]
    public class AiAssistantController : ControllerBase
    {
        private static readonly JsonSerializerOptions CompactJsonOptions = new()
        {
            ReferenceHandler = ReferenceHandler.IgnoreCycles,
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
            WriteIndented = false
        };

        private static readonly JsonSerializerOptions SseJsonOptions = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
        };

        private readonly DiagnoSysDbContext _context;
        private readonly IClinicRagService _ragService;

        public AiAssistantController(DiagnoSysDbContext context, IClinicRagService ragService)
        {
            _context = context;
            _ragService = ragService;
        }

        // POST: api/AiAssistant/ask
        [HttpPost("ask")]
        public async Task<IActionResult> AskClinicSop([FromBody] AskAiRequest request, CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(request.Question))
                return BadRequest(new { message = "Question cannot be empty." });

            var result = await _ragService.GenerateGroundedAnswerAsync(request.Question, cancellationToken: cancellationToken);
            return Ok(result);
        }

        // POST: api/AiAssistant/ask/stream
        [HttpPost("ask/stream")]
        public async Task AskClinicSopStream([FromBody] AskAiRequest request, CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(request.Question))
            {
                Response.StatusCode = StatusCodes.Status400BadRequest;
                await Response.WriteAsJsonAsync(new { message = "Question cannot be empty." }, cancellationToken);
                return;
            }

            await WriteSseStreamAsync(
                _ragService.StreamGroundedAnswerAsync(request.Question, cancellationToken: cancellationToken),
                cancellationToken);
        }

        // POST: api/AiAssistant/explain-order/5
        [HttpPost("explain-order/{orderId:int}")]
        public async Task<IActionResult> ExplainLabOrder(int orderId, CancellationToken cancellationToken)
        {
            var prepared = await BuildOrderPromptAsync(orderId, cancellationToken);
            if (prepared == null)
                return NotFound(new { message = $"Order with ID {orderId} not found." });

            var aiResponse = await _ragService.GenerateGroundedAnswerAsync(prepared.Value.Prompt, prepared.Value.OrderJson, cancellationToken);
            return Ok(aiResponse);
        }

        // POST: api/AiAssistant/explain-order/5/stream
        [HttpPost("explain-order/{orderId:int}/stream")]
        public async Task ExplainLabOrderStream(int orderId, CancellationToken cancellationToken)
        {
            var prepared = await BuildOrderPromptAsync(orderId, cancellationToken);
            if (prepared == null)
            {
                Response.StatusCode = StatusCodes.Status404NotFound;
                await Response.WriteAsJsonAsync(new { message = $"Order with ID {orderId} not found." }, cancellationToken);
                return;
            }

            await WriteSseStreamAsync(
                _ragService.StreamGroundedAnswerAsync(prepared.Value.Prompt, prepared.Value.OrderJson, cancellationToken),
                cancellationToken);
        }

        private async Task<(string Prompt, string OrderJson)?> BuildOrderPromptAsync(int orderId, CancellationToken cancellationToken)
        {
            var order = await _context.LabTests
                .Include(o => o.Patient)
                .Include(o => o.Test)
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.OrderId == orderId, cancellationToken);

            if (order == null) return null;

            object? labResult = (LabTestType)order.TestId switch
            {
                LabTestType.Cbc => await _context.Cbcs
                    .AsNoTracking()
                    .Where(c => c.OrderId == orderId)
                    .Select(c => new
                    {
                        c.Wbc,
                        c.Rbc,
                        c.Hemoglobin,
                        c.Hematocrit,
                        c.Platelets,
                        c.Mcv,
                        c.Mch,
                        c.Neutrophils,
                        c.Lymphocytes,
                        c.Monocytes,
                        c.Eosinophils,
                        c.Basophils
                    })
                    .FirstOrDefaultAsync(cancellationToken),

                LabTestType.Urinalysis => await _context.Urinalyses
                    .AsNoTracking()
                    .Where(u => u.OrderId == orderId)
                    .Select(u => new
                    {
                        u.Appearance,
                        u.Color,
                        u.Ph,
                        u.SpecificGravity,
                        u.Glucose,
                        u.Protein,
                        u.Ketones,
                        u.Nitrites,
                        u.OtherFindings
                    })
                    .FirstOrDefaultAsync(cancellationToken),

                LabTestType.Fecalysis => await _context.Fecalyses
                    .AsNoTracking()
                    .Where(f => f.OrderId == orderId)
                    .Select(f => new
                    {
                        f.Appearance,
                        f.Consistency,
                        f.OccultBlood,
                        f.ParasiteId,
                        f.Wbc,
                        f.Rbc,
                        f.Bacteria,
                        f.OtherFindings
                    })
                    .FirstOrDefaultAsync(cancellationToken),

                _ => null
            };

            var summaryPayload = new
            {
                order.OrderId,
                order.OrderDate,
                PatientSex = order.Patient?.Sex,
                PatientAge = order.Patient?.Age,
                TestName = ((LabTestType)order.TestId).ToDisplayName(order.Test?.TestName),
                ResultRecorded = labResult != null,
                ResultValues = labResult
            };

            var orderJson = JsonSerializer.Serialize(summaryPayload, CompactJsonOptions);

            var prompt = labResult != null
                ? "Compare the recorded ResultValues against the Clinic Knowledge Base reference ranges. List any potentially out-of-range values, summarize the findings in plain language for the patient, and include a physician consultation disclaimer."
                : "No lab results are recorded for this order yet. Summarize the test preparation guidelines and expected turnaround time from the Clinic Knowledge Base.";

            return (prompt, orderJson);
        }

        private async Task WriteSseStreamAsync(IAsyncEnumerable<RagStreamEvent> streamEvents, CancellationToken cancellationToken)
        {
            Response.Headers.ContentType = "text/event-stream; charset=utf-8";
            Response.Headers.CacheControl = "no-cache";
            Response.Headers["X-Accel-Buffering"] = "no";

            await foreach (var evt in streamEvents.WithCancellation(cancellationToken))
            {
                var payload = JsonSerializer.Serialize(evt, SseJsonOptions);
                await Response.WriteAsync($"data: {payload}\n\n", cancellationToken);
                await Response.Body.FlushAsync(cancellationToken);
            }
        }
    }
}
