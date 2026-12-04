using DiagnoSys_API.Data;
using Microsoft.EntityFrameworkCore;

namespace DiagnoSys_API.Services
{
    public class PatientIdGenerator : IPatientIdGenerator
    {
        public const string Prefix = "PAT-";
        public const int PadLength = 3;

        private readonly DiagnoSysDbContext _context;

        public PatientIdGenerator(DiagnoSysDbContext context)
        {
            _context = context;
        }

        public async Task<string> GenerateNextIdAsync(CancellationToken cancellationToken = default)
        {
            var existingIds = await _context.ClinicPatients
                .AsNoTracking()
                .Where(p => p.PatientId.StartsWith(Prefix))
                .Select(p => p.PatientId)
                .ToListAsync(cancellationToken);

            return ComputeNextId(existingIds);
        }

        public static string ComputeNextId(IEnumerable<string> existingIds)
        {
            int maxNumber = 0;

            foreach (var id in existingIds)
            {
                if (string.IsNullOrWhiteSpace(id) || !id.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase))
                    continue;

                var numericPart = id.Substring(Prefix.Length);
                if (int.TryParse(numericPart, out int parsed) && parsed > maxNumber)
                {
                    maxNumber = parsed;
                }
            }

            int nextNumber = maxNumber + 1;
            return $"{Prefix}{nextNumber.ToString($"D{PadLength}")}";
        }
    }
}