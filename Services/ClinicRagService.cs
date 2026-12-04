using System.Net;
using System.Text;
using System.Text.Json;

namespace DiagnoSys_API.Services
{
    public record KnowledgeChunk(string Id, string Title, string[] Tags, string Content);
    public record RagResponse(string Answer, List<string> CitedSources, bool UsedFallbackMode, string? ModelUsed = null);

    public interface IClinicRagService
    {
        List<KnowledgeChunk> RetrieveRelevantChunks(string query, int topK = 2);
        Task<RagResponse> GenerateGroundedAnswerAsync(string userPrompt, string? labOrderJson = null);
    }

    public class ClinicRagService : IClinicRagService
    {
        private readonly HttpClient _httpClient;
        private readonly IConfiguration _config;
        private readonly List<KnowledgeChunk> _knowledgeBase;

        public ClinicRagService(HttpClient httpClient, IConfiguration config)
        {
            _httpClient = httpClient;
            _config = config;

            var path = Path.Combine(AppContext.BaseDirectory, "KnowledgeBase", "clinic_sop.json");
            if (File.Exists(path))
            {
                var json = File.ReadAllText(path);
                _knowledgeBase = JsonSerializer.Deserialize<List<KnowledgeChunk>>(
                    json,
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new();
            }
            else
            {
                _knowledgeBase = new();
            }
        }

        public List<KnowledgeChunk> RetrieveRelevantChunks(string query, int topK = 2)
        {
            var tokens = query.ToLowerInvariant()
                .Split(new[] { ' ', ',', '.', '?', '!', '-', '(', ')' }, StringSplitOptions.RemoveEmptyEntries)
                .Distinct()
                .ToHashSet();

            var scored = _knowledgeBase
                .Select(chunk =>
                {
                    int tagScore = chunk.Tags.Count(t => tokens.Contains(t.ToLowerInvariant())) * 3;
                    int textScore = tokens.Count(t =>
                        t.Length > 2 &&
                        (chunk.Title.Contains(t, StringComparison.OrdinalIgnoreCase) ||
                         chunk.Content.Contains(t, StringComparison.OrdinalIgnoreCase)));
                    return new { Chunk = chunk, Score = tagScore + textScore };
                })
                .Where(x => x.Score > 0)
                .OrderByDescending(x => x.Score)
                .Take(topK)
                .Select(x => x.Chunk)
                .ToList();

            return scored.Count > 0 ? scored : _knowledgeBase.Take(1).ToList();
        }

        public async Task<RagResponse> GenerateGroundedAnswerAsync(string userPrompt, string? labOrderJson = null)
        {
            var searchSeed = string.IsNullOrWhiteSpace(labOrderJson) ? userPrompt : $"{userPrompt} {labOrderJson}";
            var chunks = RetrieveRelevantChunks(searchSeed, topK: 2);
            var citedSources = chunks.Select(c => $"{c.Id}: {c.Title}").ToList();
            var contextBlock = string.Join("\n\n", chunks.Select(c => $"[{c.Id} - {c.Title}]\n{c.Content}"));

            var apiKey = _config["AiSettings:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return BuildFallbackResponse("API key not configured.", contextBlock, citedSources);
            }

            var primaryModel = _config["AiSettings:Model"] ?? "gemini-3.8-flash";

            // Automatic failover order if a model hits a 503 high-demand spike or 429 rate limit
            var modelsToTry = new[] { primaryModel, "gemini-3.5-flash-lite", "gemini-4-hydrogen" }
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            var promptText = BuildGroundedPrompt(contextBlock, userPrompt, labOrderJson);
            var payload = new
            {
                contents = new[]
                {
                    new { parts = new[] { new { text = promptText } } }
                }
            };

            string lastError = "AI service temporarily unavailable.";

            foreach (var model in modelsToTry)
            {
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";

                try
                {
                    var response = await _httpClient.PostAsJsonAsync(endpoint, payload);

                    if (response.IsSuccessStatusCode)
                    {
                        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                        var text = doc.RootElement
                            .GetProperty("candidates")[0]
                            .GetProperty("content")
                            .GetProperty("parts")[0]
                            .GetProperty("text")
                            .GetString() ?? "No response generated.";

                        return new RagResponse(text, citedSources, UsedFallbackMode: false, ModelUsed: model);
                    }

                    var body = await response.Content.ReadAsStringAsync();
                    lastError = $"{model} returned {(int)response.StatusCode}";

                    // Fail over to the next model on transient capacity/rate-limit errors
                    if (response.StatusCode is HttpStatusCode.ServiceUnavailable
                        or HttpStatusCode.TooManyRequests
                        or HttpStatusCode.InternalServerError)
                    {
                        await Task.Delay(500);
                        continue;
                    }

                    // For non-transient errors (e.g., 400 Bad Request / 403 Invalid Key), stop immediately
                    throw new InvalidOperationException($"AI Provider returned {(int)response.StatusCode}: {body}");
                }
                catch (HttpRequestException ex)
                {
                    lastError = $"Network error calling {model}: {ex.Message}";
                }
            }

            // Graceful degradation: never crash the demo if all remote models are busy
            return BuildFallbackResponse(lastError, contextBlock, citedSources);
        }

        private static string BuildGroundedPrompt(string contextBlock, string userPrompt, string? labOrderJson)
        {
            var systemInstruction = """
                You are the DiagnoSys Clinical Laboratory Assistant.
                RULES:
                1. Answer strictly using the provided Clinic Knowledge Base passages and Lab Order JSON.
                2. If the answer is not in the provided context, say so clearly instead of guessing.
                3. Never issue a medical diagnosis or prescribe treatment. End lab result explanations with a reminder to consult a licensed physician.
                4. Keep responses concise, structured with bullet points, and cite the SOP ID (e.g., [SOP-CBC-01]).
                """;

            var sb = new StringBuilder();
            sb.AppendLine(systemInstruction);
            sb.AppendLine("\n--- CLINIC KNOWLEDGE BASE ---");
            sb.AppendLine(contextBlock);

            if (!string.IsNullOrWhiteSpace(labOrderJson))
            {
                sb.AppendLine("\n--- PATIENT LAB ORDER DATA (JSON) ---");
                sb.AppendLine(labOrderJson);
            }

            sb.AppendLine("\n--- REQUEST ---");
            sb.AppendLine(userPrompt);
            return sb.ToString();
        }

        private static RagResponse BuildFallbackResponse(string reason, string contextBlock, List<string> citedSources)
        {
            var message = $"[Local Clinic SOP Fallback — {reason}]\n\n" +
                          $"Relevant Clinic Guidelines:\n{contextBlock}";
            return new RagResponse(message, citedSources, UsedFallbackMode: true, ModelUsed: "local-sop-fallback");
        }
    }
}