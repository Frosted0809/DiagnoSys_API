using AutoMapper;
using DiagnoSys_API.Data;
using DiagnoSys_API.DTOs;
using DiagnoSys_API.Enums;
using DiagnoSys_API.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DiagnoSys_API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class LabTestsController : ControllerBase
    {
        private readonly DiagnoSysDbContext _context;
        private readonly IMapper _mapper;

        public LabTestsController(DiagnoSysDbContext context, IMapper mapper)
        {
            _context = context;
            _mapper = mapper;
        }

        // GET: api/LabTests
        [HttpGet]
        public async Task<ActionResult<IEnumerable<LabTestDto>>> GetLabTests()
        {
            var orders = await _context.LabTests
                .Include(o => o.Patient)
                .Include(o => o.Test)
                .AsNoTracking()
                .ToListAsync();

            return Ok(_mapper.Map<IEnumerable<LabTestDto>>(orders));
        }

        // GET: api/LabTests/5
        [HttpGet("{id}")]
        public async Task<ActionResult<LabTestDto>> GetLabTest(int id)
        {
            var order = await _context.LabTests
                .Include(o => o.Patient)
                .Include(o => o.Test)
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.OrderId == id);

            if (order == null)
            {
                return NotFound(new { message = $"Order with ID {id} not found." });
            }

            return Ok(_mapper.Map<LabTestDto>(order));
        }

        // GET: api/LabTests/5/result-info
        // Pattern 2: Resolves specialized result routing for known tests and falls back gracefully for future DB tests
        [HttpGet("{id}/result-info")]
        public async Task<IActionResult> GetLabTestResultInfo(int id)
        {
            var order = await _context.LabTests
                .Include(o => o.Test)
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.OrderId == id);

            if (order == null)
            {
                return NotFound(new { message = $"Order with ID {id} not found." });
            }

            var testType = (LabTestType)order.TestId;
            var hasResultRecorded = await HasSpecializedResultAsync(order.OrderId, testType);

            return Ok(new
            {
                order.OrderId,
                order.TestId,
                TestDisplayName = testType.ToDisplayName(order.Test?.TestName), // Verify TestName property in LabTestCatalog.cs
                HasSpecializedResultTable = testType.HasSpecializedTable(),
                HasResultRecorded = hasResultRecorded,
                ResultEndpoint = testType.GetResultEndpoint()
            });
        }

        // POST: api/LabTests
        [HttpPost]
        public async Task<ActionResult<LabTestDto>> CreateLabTest(CreateLabTestDto createDto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // 1. Validate Foreign Keys against the database (allows future catalog tests automatically)
            var patientExists = await _context.ClinicPatients.AnyAsync(p => p.PatientId == createDto.PatientId);
            if (!patientExists)
            {
                return BadRequest(new { message = $"Patient with ID '{createDto.PatientId}' does not exist." });
            }

            var catalogItem = await _context.LabTestCatalogs
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.TestId == createDto.TestId);

            if (catalogItem == null)
            {
                return BadRequest(new { message = $"Test Catalog item with ID {createDto.TestId} does not exist." });
            }

            // 2. Map and set defaults
            var order = _mapper.Map<LabTest>(createDto);
            order.OrderDate = createDto.OrderDate ?? DateOnly.FromDateTime(DateTime.Today);
            order.CreatedAt = DateTime.UtcNow;
            order.UpdatedAt = DateTime.UtcNow;

            _context.LabTests.Add(order);
            await _context.SaveChangesAsync();

            // 3. Return rich DTO
            var createdOrder = await _context.LabTests
                .Include(o => o.Patient)
                .Include(o => o.Test)
                .AsNoTracking()
                .FirstOrDefaultAsync(o => o.OrderId == order.OrderId);

            return CreatedAtAction(nameof(GetLabTest), new { id = order.OrderId }, _mapper.Map<LabTestDto>(createdOrder));
        }

        // PUT: api/LabTests/5
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateLabTest(int id, UpdateLabTestDto updateDto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var order = await _context.LabTests.FirstOrDefaultAsync(o => o.OrderId == id);
            if (order == null)
            {
                return NotFound(new { message = $"Order with ID {id} not found." });
            }

            _mapper.Map(updateDto, order);
            order.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE: api/LabTests/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteLabTest(int id)
        {
            var order = await _context.LabTests
                .Include(o => o.Test)
                .FirstOrDefaultAsync(o => o.OrderId == id);

            if (order == null)
            {
                return NotFound(new { message = $"Order with ID {id} not found." });
            }

            var testType = (LabTestType)order.TestId;
            if (await HasSpecializedResultAsync(order.OrderId, testType))
            {
                return BadRequest(new
                {
                    message = $"Cannot delete Order #{id} because it already has a recorded {testType.ToDisplayName(order.Test?.TestName)} result."
                });
            }

            _context.LabTests.Remove(order);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // Fallback safety net for payments or any future result tables added to SQL Server
                return BadRequest(new { message = "Cannot delete this order because it has associated test results or payments." });
            }

            return NoContent();
        }

        // Centralized Pattern 2 lookup: eliminates scattered magic-number checks across controllers
        private Task<bool> HasSpecializedResultAsync(int orderId, LabTestType testType) => testType switch
        {
            LabTestType.Cbc => _context.Cbcs.AnyAsync(c => c.OrderId == orderId),
            LabTestType.Urinalysis => _context.Urinalyses.AnyAsync(u => u.OrderId == orderId), // Verify DbSet name in DiagnoSysDbContext.cs
            LabTestType.Fecalysis => _context.Fecalyses.AnyAsync(f => f.OrderId == orderId),   // Verify DbSet name in DiagnoSysDbContext.cs
            _ => Task.FromResult(false)
        };
    }
}