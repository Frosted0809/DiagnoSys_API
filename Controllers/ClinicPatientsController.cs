using AutoMapper;
using DiagnoSys_API.Data;
using DiagnoSys_API.DTOs;
using DiagnoSys_API.Models;
using DiagnoSys_API.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DiagnoSys_API.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ClinicPatientsController : ControllerBase
    {
        private readonly DiagnoSysDbContext _context;
        private readonly IMapper _mapper;
        private readonly IPatientIdGenerator _patientIdGenerator;

        public ClinicPatientsController(
            DiagnoSysDbContext context,
            IMapper mapper,
            IPatientIdGenerator patientIdGenerator)
        {
            _context = context;
            _mapper = mapper;
            _patientIdGenerator = patientIdGenerator;
        }

        // GET: api/ClinicPatients
        [HttpGet]
        public async Task<ActionResult<IEnumerable<ClinicPatientDto>>> GetClinicPatients()
        {
            var patients = await _context.ClinicPatients
                .AsNoTracking()
                .ToListAsync();

            return Ok(_mapper.Map<IEnumerable<ClinicPatientDto>>(patients));
        }

        // GET: api/ClinicPatients/PAT-001
        [HttpGet("{id}")]
        public async Task<ActionResult<ClinicPatientDto>> GetClinicPatient(string id)
        {
            var patient = await _context.ClinicPatients
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.PatientId == id);

            if (patient == null)
            {
                return NotFound(new { message = $"Patient with ID '{id}' not found." });
            }

            return Ok(_mapper.Map<ClinicPatientDto>(patient));
        }

        // POST: api/ClinicPatients
        [HttpPost]
        public async Task<ActionResult<ClinicPatientDto>> CreateClinicPatient(CreateClinicPatientDto createDto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            const int maxRetries = 3;

            for (int attempt = 1; attempt <= maxRetries; attempt++)
            {
                var patient = _mapper.Map<ClinicPatient>(createDto);
                patient.PatientId = await _patientIdGenerator.GenerateNextIdAsync();
                patient.CreatedAt = DateTime.UtcNow;
                patient.UpdatedAt = DateTime.UtcNow;

                _context.ClinicPatients.Add(patient);

                try
                {
                    await _context.SaveChangesAsync();

                    return CreatedAtAction(
                        nameof(GetClinicPatient),
                        new { id = patient.PatientId },
                        _mapper.Map<ClinicPatientDto>(patient));
                }
                catch (DbUpdateException) when (attempt < maxRetries)
                {
                    // Detach conflicted entity so the next attempt recalculates a fresh PAT-### ID
                    _context.Entry(patient).State = EntityState.Detached;
                }
            }

            return Conflict(new { message = "Could not generate a unique Patient ID due to concurrent requests. Please try again." });
        }

        // PUT: api/ClinicPatients/PAT-001
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateClinicPatient(string id, UpdateClinicPatientDto updateDto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            var patient = await _context.ClinicPatients.FirstOrDefaultAsync(p => p.PatientId == id);
            if (patient == null)
            {
                return NotFound(new { message = $"Patient with ID '{id}' not found." });
            }

            _mapper.Map(updateDto, patient);
            patient.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE: api/ClinicPatients/PAT-001
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteClinicPatient(string id)
        {
            var patient = await _context.ClinicPatients.FirstOrDefaultAsync(p => p.PatientId == id);
            if (patient == null)
            {
                return NotFound(new { message = $"Patient with ID '{id}' not found." });
            }

            _context.ClinicPatients.Remove(patient);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return BadRequest(new { message = "Cannot delete this patient because they have associated lab orders or records." });
            }

            return NoContent();
        }
    }
}