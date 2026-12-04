using System.Net;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace DiagnoSys_API.Services
{
    public record KnowledgeChunk(string Id, string Title, string[] Tags, string Content);
    public record RagResponse(string Answer, List<string> CitedSources, bool UsedFallbackMode, string? ModelUsed = null);
    public record RagStreamEvent(
        string Type,
        string? Text = null,
        List<string>? CitedSources = null,
        bool? UsedFallbackMode = null,
        string? ModelUsed = null);

    public interface IClinicRagService
    {
        List<KnowledgeChunk> RetrieveRelevantChunks(string query, int topK = 2);
        Task<RagResponse> GenerateGroundedAnswerAsync(string userPrompt, string? labOrderJson = null, CancellationToken cancellationToken = default);
        IAsyncEnumerable<RagStreamEvent> StreamGroundedAnswerAsync(string userPrompt, string? labOrderJson = null, CancellationToken cancellationToken = default);
    }

    public class ClinicRagService : IClinicRagService
    {
        private static readonly Lazy<List<KnowledgeChunk>> SharedKnowledgeBase = new(LoadKnowledgeBase);
        private static readonly TimeSpan PerModelTimeout = TimeSpan.FromSeconds(15);
        private static readonly TimeSpan CacheDuration = TimeSpan.FromMinutes(20);

        private const string SystemInstructionText = """
            You are the DiagnoSys Clinical Laboratory Assistant.
            RULES:
            1. Answer strictly using the provided Clinic Knowledge Base passages and Lab Order JSON.
            2. If the answer is not in the provided context, say so clearly instead of guessing.
            3. Never issue a medical diagnosis or prescribe treatment. End lab result explanations with a reminder to consult a licensed physician.
            4. Keep responses concise, structured with bullet points, and cite the SOP ID (e.g., [SOP-CBC-01]).
            """;

        private readonly HttpClient _httpClient;
        private readonly IConfiguration _config;
        private readonly IMemoryCache _cache;
        private readonly List<KnowledgeChunk> _knowledgeBase;

        public ClinicRagService(HttpClient httpClient, IConfiguration config, IMemoryCache cache)
        {
            _httpClient = httpClient;
            _config = config;
            _cache = cache;
            _knowledgeBase = SharedKnowledgeBase.Value;
        }

        private static List<KnowledgeChunk> LoadKnowledgeBase()
        {
            var path = Path.Combine(AppContext.BaseDirectory, "KnowledgeBase", "clinic_sop.json");
            if (!File.Exists(path)) return new List<KnowledgeChunk>();

            var json = File.ReadAllText(path);
            return JsonSerializer.Deserialize<List<KnowledgeChunk>>(
                json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new List<KnowledgeChunk>();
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

        public async Task<RagResponse> GenerateGroundedAnswerAsync(
            string userPrompt,
            string? labOrderJson = null,
            CancellationToken cancellationToken = default)
        {
            var cacheKey = GetCacheKey(userPrompt, labOrderJson);
            if (cacheKey != null && _cache.TryGetValue(cacheKey, out RagResponse? cached) && cached != null)
            {
                return cached;
            }

            var (citedSources, contextBlock) = BuildContext(userPrompt, labOrderJson);
            var apiKey = _config["AiSettings:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return BuildFallbackResponse("API key not configured.", contextBlock, citedSources);
            }

            var modelsToTry = GetModelsToTry();
            var payload = BuildRequestPayload(contextBlock, userPrompt, labOrderJson);
            string lastError = "AI service temporarily unavailable.";

            foreach (var model in modelsToTry)
            {
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";

                try
                {
                    using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                    attemptCts.CancelAfter(PerModelTimeout);

                    using var response = await _httpClient.PostAsJsonAsync(endpoint, payload, attemptCts.Token);

                    if (response.IsSuccessStatusCode)
                    {
                        var responseJson = await response.Content.ReadAsStringAsync(cancellationToken);
                        var text = ExtractTextFromGeminiJson(responseJson) ?? "No response generated.";
                        var ragResult = new RagResponse(text, citedSources, UsedFallbackMode: false, ModelUsed: model);

                        if (cacheKey != null)
                        {
                            _cache.Set(cacheKey, ragResult, new MemoryCacheEntryOptions
                            {
                                SlidingExpiration = CacheDuration
                            });
                        }

                        return ragResult;
                    }

                    var body = await response.Content.ReadAsStringAsync(cancellationToken);
                    lastError = $"{model} returned {(int)response.StatusCode}";

                    if (IsTransientStatus(response.StatusCode))
                    {
                        await Task.Delay(300, cancellationToken);
                        continue;
                    }

                    throw new InvalidOperationException($"AI Provider returned {(int)response.StatusCode}: {body}");
                }
                catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    lastError = $"{model} timed out after {(int)PerModelTimeout.TotalSeconds}s";
                }
                catch (HttpRequestException ex)
                {
                    lastError = $"Network error calling {model}: {ex.Message}";
                }
            }

            return BuildFallbackResponse(lastError, contextBlock, citedSources);
        }

        public async IAsyncEnumerable<RagStreamEvent> StreamGroundedAnswerAsync(
            string userPrompt,
            string? labOrderJson = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            var cacheKey = GetCacheKey(userPrompt, labOrderJson);
            if (cacheKey != null && _cache.TryGetValue(cacheKey, out RagResponse? cached) && cached != null)
            {
                yield return new RagStreamEvent(
                    "meta",
                    CitedSources: cached.CitedSources,
                    UsedFallbackMode: cached.UsedFallbackMode,
                    ModelUsed: $"{cached.ModelUsed} (cached)");
                yield return new RagStreamEvent("delta", Text: cached.Answer);
                yield return new RagStreamEvent("done");
                yield break;
            }

            var (citedSources, contextBlock) = BuildContext(userPrompt, labOrderJson);
            var apiKey = _config["AiSettings:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                var fb = BuildFallbackResponse("API key not configured.", contextBlock, citedSources);
                yield return new RagStreamEvent("meta", CitedSources: fb.CitedSources, UsedFallbackMode: true, ModelUsed: fb.ModelUsed);
                yield return new RagStreamEvent("delta", Text: fb.Answer);
                yield return new RagStreamEvent("done");
                yield break;
            }

            var modelsToTry = GetModelsToTry();
            var payloadJson = JsonSerializer.Serialize(BuildRequestPayload(contextBlock, userPrompt, labOrderJson));
            string lastError = "AI service temporarily unavailable.";

            foreach (var model in modelsToTry)
            {
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse&key={apiKey}";
                HttpResponseMessage? response = null;
                bool fatalError = false;
                string? fatalMessage = null;

                try
                {
                    using var attemptCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                    attemptCts.CancelAfter(PerModelTimeout);

                    using var request = new HttpRequestMessage(HttpMethod.Post, endpoint)
                    {
                        Content = new StringContent(payloadJson, Encoding.UTF8, "application/json")
                    };

                    response = await _httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, attemptCts.Token);

                    if (!response.IsSuccessStatusCode)
                    {
                        var body = await response.Content.ReadAsStringAsync(cancellationToken);
                        lastError = $"{model} returned {(int)response.StatusCode}";
                        var status = response.StatusCode;
                        response.Dispose();
                        response = null;

                        if (IsTransientStatus(status))
                        {
                            await Task.Delay(300, cancellationToken);
                            continue;
                        }

                        fatalError = true;
                        fatalMessage = $"AI Provider returned {(int)status}: {body}";
                    }
                }
                catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    lastError = $"{model} timed out after {(int)PerModelTimeout.TotalSeconds}s";
                    response?.Dispose();
                    response = null;
                    continue;
                }
                catch (HttpRequestException ex)
                {
                    lastError = $"Network error calling {model}: {ex.Message}";
                    response?.Dispose();
                    response = null;
                    continue;
                }

                if (fatalError)
                {
                    throw new InvalidOperationException(fatalMessage ?? lastError);
                }

                if (response == null) continue;

                using (response)
                {
                    yield return new RagStreamEvent("meta", CitedSources: citedSources, UsedFallbackMode: false, ModelUsed: model);

                    var fullAnswer = new StringBuilder();
                    using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                    using var reader = new StreamReader(stream, Encoding.UTF8);

                    while (!reader.EndOfStream && !cancellationToken.IsCancellationRequested)
                    {
                        var line = await reader.ReadLineAsync(cancellationToken);
                        if (string.IsNullOrWhiteSpace(line) || !line.StartsWith("data:", StringComparison.Ordinal))
                        {
                            continue;
                        }

                        var data = line.Substring(5).Trim();
                        if (string.IsNullOrEmpty(data) || data == "[DONE]") continue;

                        var chunkText = ExtractTextFromGeminiJson(data);
                        if (!string.IsNullOrEmpty(chunkText))
                        {
                            fullAnswer.Append(chunkText);
                            yield return new RagStreamEvent("delta", Text: chunkText);
                        }
                    }

                    if (cacheKey != null && fullAnswer.Length > 0)
                    {
                        _cache.Set(
                            cacheKey,
                            new RagResponse(fullAnswer.ToString(), citedSources, UsedFallbackMode: false, ModelUsed: model),
                            new MemoryCacheEntryOptions { SlidingExpiration = CacheDuration });
                    }

                    yield return new RagStreamEvent("done");
                    yield break;
                }
            }

            var fallback = BuildFallbackResponse(lastError, contextBlock, citedSources);
            yield return new RagStreamEvent("meta", CitedSources: fallback.CitedSources, UsedFallbackMode: true, ModelUsed: fallback.ModelUsed);
            yield return new RagStreamEvent("delta", Text: fallback.Answer);
            yield return new RagStreamEvent("done");
        }

        private (List<string> CitedSources, string ContextBlock) BuildContext(string userPrompt, string? labOrderJson)
        {
            var searchSeed = string.IsNullOrWhiteSpace(labOrderJson) ? userPrompt : $"{userPrompt} {labOrderJson}";
            var chunks = RetrieveRelevantChunks(searchSeed, topK: 2);
            var citedSources = chunks.Select(c => $"{c.Id}: {c.Title}").ToList();
            var contextBlock = string.Join("\n\n", chunks.Select(c => $"[{c.Id} - {c.Title}]\n{c.Content}"));
            return (citedSources, contextBlock);
        }

        private List<string> GetModelsToTry()
        {
            var primaryModel = _config["AiSettings:Model"] ?? "gemini-3.8-flash";
            return new[] { primaryModel, "gemini-3.5-flash-lite", "gemini-4-hydrogen" }
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        private static string? GetCacheKey(string userPrompt, string? labOrderJson)
        {
            if (!string.IsNullOrWhiteSpace(labOrderJson)) return null;
            return $"sop_rag:{userPrompt.Trim().ToLowerInvariant()}";
        }

        private static bool IsTransientStatus(HttpStatusCode statusCode) =>
            statusCode is HttpStatusCode.ServiceUnavailable
                or HttpStatusCode.TooManyRequests
                or HttpStatusCode.InternalServerError
                or HttpStatusCode.BadGateway
                or HttpStatusCode.GatewayTimeout;

        private static object BuildRequestPayload(string contextBlock, string userPrompt, string? labOrderJson)
        {
            var sb = new StringBuilder();
            sb.AppendLine("--- CLINIC KNOWLEDGE BASE ---");
            sb.AppendLine(contextBlock);

            if (!string.IsNullOrWhiteSpace(labOrderJson))
            {
                sb.AppendLine("\n--- PATIENT LAB ORDER DATA (JSON) ---");
                sb.AppendLine(labOrderJson);
            }

            sb.AppendLine("\n--- REQUEST ---");
            sb.AppendLine(userPrompt);

            return new
            {
                systemInstruction = new
                {
                    parts = new[] { new { text = SystemInstructionText } }
                },
                contents = new[]
                {
                    new { parts = new[] { new { text = sb.ToString() } } }
                },
                generationConfig = new
                {
                    maxOutputTokens = 450,
                    temperature = 0.2
                }
            };
        }

        private static string? ExtractTextFromGeminiJson(string json)
        {
            try
            {
                using var doc = JsonDocument.Parse(json);
                if (!doc.RootElement.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
                    return null;

                var first = candidates[0];
                if (!first.TryGetProperty("content", out var content) ||
                    !content.TryGetProperty("parts", out var parts) ||
                    parts.GetArrayLength() == 0)
                    return null;

                var sb = new StringBuilder();
                foreach (var part in parts.EnumerateArray())
                {
                    if (part.TryGetProperty("text", out var textProp))
                    {
                        sb.Append(textProp.GetString());
                    }
                }
                return sb.Length > 0 ? sb.ToString() : null;
            }
            catch (JsonException)
            {
                return null;
            }
        }

        private static RagResponse BuildFallbackResponse(string reason, string contextBlock, List<string> citedSources)
        {
            var message = $"[Local Clinic SOP Fallback - {reason}]\n\n" +
                          $"Relevant Clinic Guidelines:\n{contextBlock}";
            return new RagResponse(message, citedSources, UsedFallbackMode: true, ModelUsed: "local-sop-fallback");
        }
    }
}
