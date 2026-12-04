namespace DiagnoSys_API.Services
{
    public interface IPatientIdGenerator
    {
        Task<string> GenerateNextIdAsync(CancellationToken cancellationToken = default);
    }
}