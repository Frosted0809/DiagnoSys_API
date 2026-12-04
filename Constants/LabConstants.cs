namespace DiagnoSys_API.Constants
{
    public static class OrderStatus
    {
        public const string Pending = "Pending";
        public const string InProgress = "In Progress";
        public const string Completed = "Completed";
        public const string Cancelled = "Cancelled";
    }

    public static class PaymentStatus
    {
        public const string Unpaid = "Unpaid";
        public const string Partial = "Partial";
        public const string Paid = "Paid";
    }

    public static class PatientIdFormat
    {
        public const string Prefix = "PAT-";
        public const int PadLength = 3; // PAT-001
    }
}