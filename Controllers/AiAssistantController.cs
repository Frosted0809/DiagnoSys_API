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
        private readonly DiagnoSysDbContext _context;
        private readonly IClinicRagService _ragService;

        public AiAssistantController(DiagnoSysDbContext context, IClinicRagService ragService)
        {
            _context = context;
            _ragService = ragService;
        }

        // POST: api/AiAssistant/ask
        [HttpPost("ask")]
        public async Task<IActionResult> AskClinicSop([FromBody] AskAiRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Question))
                return BadRequest(new { message = "Question cannot be empty." });

            var result = await _ragService.GenerateGroundedAnswerAsync(request.Question);
            return Ok(result);
        }

        // POST: api/AiAssistant/explain-order/5
        [HttpPost("explain-order/{orderId:int}")]
        public async Task<IActionResult> ExplainLabOrder(int orderId)
        {
            var order = await _context.LabTests
                .Include(o => o.Patient)
                .Include(o => o.Test)
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.OrderId == orderId);

            if (order == null)
                return NotFound(new { message = $"Order with ID {orderId} not found." });

            // Fetch specialized result using Pattern 2 switch (match your exact DbSet names from LabTestsController)
            object? labResult = (LabTestType)order.TestId switch
            {
                LabTestType.Cbc => await _context.Cbcs.AsNoTracking().FirstOrDefaultAsync(c => c.OrderId == orderId),
                LabTestType.Urinalysis => await _context.Urinalyses.AsNoTracking().FirstOrDefaultAsync(u => u.OrderId == orderId),
                LabTestType.Fecalysis => await _context.Fecalyses.AsNoTracking().FirstOrDefaultAsync(f => f.OrderId == orderId),
                _ => null
            };

            var summaryPayload = new
            {
                order.OrderId,
                order.OrderDate,
                TestName = ((LabTestType)order.TestId).ToDisplayName(order.Test?.TestName),
                ResultRecorded = labResult != null,
                ResultValues = labResult
            };

            var orderJson = JsonSerializer.Serialize(summaryPayload, new JsonSerializerOptions
            {
                ReferenceHandler = ReferenceHandler.IgnoreCycles,
                WriteIndented = true
            });

            var prompt = labResult != null
                ? "Compare the recorded ResultValues against the Clinic Knowledge Base reference ranges. List any potentially out-of-range values, summarize the findings in plain language for the patient, and include a physician consultation disclaimer."
                : "No lab results are recorded for this order yet. Summarize the test preparation guidelines and expected turnaround time from the Clinic Knowledge Base.";

            var aiResponse = await _ragService.GenerateGroundedAnswerAsync(prompt, orderJson);
            return Ok(aiResponse);
        }
    }
}