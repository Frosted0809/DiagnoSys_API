namespace DiagnoSys_API.Enums
{
    /// <summary>
    /// Maps specialized result tables to their LabTestCatalog.TestId values.
    /// Confirm these IDs match your SQL Server LabTestCatalog table.
    /// </summary>
    public enum LabTestType
    {
        Cbc = 1,
        Urinalysis = 2,
        Fecalysis = 3
    }

    public static class LabTestTypeExtensions
    {
        public static bool HasSpecializedTable(this LabTestType testType) => testType switch
        {
            LabTestType.Cbc => true,
            LabTestType.Urinalysis => true,
            LabTestType.Fecalysis => true,
            _ => false // Future tests (e.g., X-Ray) fall back gracefully
        };

        public static string ToDisplayName(this LabTestType testType, string? fallbackCatalogName = null) => testType switch
        {
            LabTestType.Cbc => "Complete Blood Count (CBC)",
            LabTestType.Urinalysis => "Urinalysis",
            LabTestType.Fecalysis => "Fecalysis",
            _ => string.IsNullOrWhiteSpace(fallbackCatalogName)
                ? "General Laboratory Test"
                : fallbackCatalogName
        };

        public static string? GetResultEndpoint(this LabTestType testType) => testType switch
        {
            LabTestType.Cbc => "/api/Cbc",
            LabTestType.Urinalysis => "/api/Urinalysi",
            LabTestType.Fecalysis => "/api/Fecalysi",
            _ => null // No dedicated endpoint yet for newly added DB tests
        };
    }
}