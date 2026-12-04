# DiagnoSys API — Finals Phase Updates

**Date:** December 4, 2026  
**Status:** Phase 1 (Backend Optimizations) & Phase 2 (RAG AI Integration) Complete

---

## Summary of Changes

### 1. Centralized "Magic Number" & Constant Logic (Pattern 2 for Future Tests)
* Added `Enums/LabTestType.cs` defining `LabTestType` (`Cbc = 1`, `Urinalysis = 2`, `Fecalysis = 3`) along with `LabTestTypeExtensions` (`HasSpecializedTable`, `ToDisplayName`, `GetResultEndpoint`).
* Added `Constants/LabConstants.cs` to centralize order statuses, payment statuses, and patient ID formatting rules.
* Refactored `Controllers/LabTestsController.cs`:
  * Validates `TestId` against SQL Server `LabTestCatalogs` rather than restricting to enum values, allowing newly added tests (e.g., X-Ray) to work without code changes.
  * Added centralized `HasSpecializedResultAsync` lookup with a safe `_` fallback branch.
  * Added `GET /api/LabTests/{id}/result-info` to expose dynamic result routing metadata for the frontend.
* Refactored `Controllers/CbcController.cs` to enforce that the target order's `TestId` matches `(int)LabTestType.Cbc` before inserting a CBC result.

### 2. Automated Server-Side Sequential Patient ID (`PAT-###`)
* Removed manual `PatientId` input from `CreateClinicPatientDto`.
* Added `Services/IPatientIdGenerator.cs` and `Services/PatientIdGenerator.cs` to compute the next numeric sequence (`PAT-001` ➔ `PAT-002`, safely rolling over past `PAT-999` without alphabetical sort bugs).
* Updated `Controllers/ClinicPatientsController.cs` to inject `IPatientIdGenerator` with a 3-attempt concurrency retry loop on `POST /api/ClinicPatients`.

### 3. API Readiness & CORS Configuration
* Updated `Program.cs`:
  * Registered `IPatientIdGenerator` and typed `HttpClient` for `IClinicRagService`.
  * Enabled `AllowFrontend` CORS policy for local web app ports (`5173`, `3000`, `7001`).
  * Configured `ReferenceHandler.IgnoreCycles` and `JsonIgnoreCondition.WhenWritingNull` for clean nested JSON payloads.
  * Scoped `UseHttpsRedirection()` outside Development to prevent local CORS preflight redirect errors.
* Generated a clean `.NET` `.gitignore` so `bin/` and `obj/` build artifacts are excluded from source control.

### 4. RAG-Powered Clinical AI Assistant
* Added local knowledge base at `KnowledgeBase/clinic_sop.json` covering CBC, Urinalysis, Fecalysis reference ranges, specimen prep, and clinic release policies.
* Added `Services/ClinicRagService.cs`:
  * Retrieves top matching local SOP passages by tag and keyword relevance before prompting the LLM.
  * Calls the Gemini API (`gemini-3.8-flash`) with automatic multi-model failover (`gemini-3.5-flash-lite`, `gemini-4-hydrogen`) on `503`/`429` transient errors, plus graceful local-SOP fallback so live demos never crash.
  * Configured API credentials securely via .NET User Secrets (`secrets.json`, excluded from Git).
* Added `Controllers/AiAssistantController.cs`:
  * `POST /api/AiAssistant/ask` — Grounded Clinic SOP Q&A with explicit source citations.
  * `POST /api/AiAssistant/explain-order/{orderId}` — Fetches a patient's lab order and specialized result, compares values against local reference ranges, and returns a plain-language summary with a non-diagnostic physician disclaimer.

---

## Verification Log
* **`dotnet build`:** Passed with 0 errors after controller, service, and `Program.cs` updates.
* **Resilience Check (`503 UNAVAILABLE`):** Caught a live Gemini high-demand spike during initial Swagger testing; implemented multi-model failover and local SOP fallback in `ClinicRagService.cs`.
* **Live RAG Test (`POST /api/AiAssistant/ask`):** Verified `"usedFallbackMode": false`, `"modelUsed": "gemini-3.8-flash"`, accurate `[SOP-CBC-01]` citation, and automatic physician disclaimer.

---

## Next Steps (Phase 3)
* Build the web frontend dashboard (Patients, Lab Orders & Results, Billing/Payments, and integrated AI Clinical Assistant).
* Add `xUnit` test project (`DiagnoSys_API.Tests`) for `LabTestType` and `PatientIdGenerator`.
* Finalize `PROMPT_LOG.md` for Finals presentation and grading rubric.