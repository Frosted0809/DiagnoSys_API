# DiagnoSys_API — Project Context & Architecture

## 1. Project Context

**DiagnoSys_API** is a Clinical Laboratory Management System built with **ASP.NET Core 8** and **Microsoft SQL Server**. It manages patient registration, laboratory test catalogs, lab orders, specialized test results (CBC, Urinalysis, Fecalysis), billing/payments, clinic staff users, and a RAG-powered Clinical AI Assistant backed by local clinic SOPs.

---

## 2. Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Runtime & Framework** | ASP.NET Core 8 (`net8.0`) | C# 12 Web API (`DiagnoSys_API.csproj`) |
| **Database & ORM** | SQL Server + EF Core 8 (`8.0.31`) | Database-First via `DiagnoSysDbContext` and `Data/DiagnoSysDB.sql` |
| **Object Mapping** | AutoMapper (`16.2.0`) | Configured in `Mapping/MappingProfile.cs` |
| **API Documentation** | Swashbuckle / Swagger (`6.6.2`) | Enabled in `Development` at `/swagger` |
| **AI / RAG** | Google Gemini API + Local JSON | `Services/ClinicRagService.cs` + `KnowledgeBase/clinic_sop.json` |
| **Frontend** | HTML5, Tailwind CSS (CDN), Vanilla JS | Zero-build SPA served from `wwwroot/index.html` at `/` |
| **Secrets Management** | .NET User Secrets | `UserSecretsId: 4532c94d-d3b4-4496-92ca-fb1f65b485ab` |

---

## 3. Project Structure

```text
DiagnoSys_API/
├── Constants/
│   └── LabConstants.cs            # OrderStatus, PaymentStatus, PatientIdFormat (PAT-###)
├── Controllers/
│   ├── AiAssistantController.cs   # POST /api/AiAssistant/ask & /explain-order/{orderId}
│   ├── CbcController.cs           # /api/Cbc specialized results
│   ├── ClinicPatientsController.cs# /api/ClinicPatients (auto PAT-### generation)
│   ├── FecalysiController.cs      # /api/Fecalysi specialized results
│   ├── LabTestCatalogController.cs# /api/LabTestCatalog available tests & pricing
│   ├── LabTestsController.cs      # /api/LabTests orders + /{id}/result-info
│   ├── PaymentsController.cs      # /api/Payments billing records
│   ├── UrinalysiController.cs     # /api/Urinalysi specialized results
│   └── UsersController.cs         # /api/Users staff accounts
├── Data/
│   ├── DiagnoSysDB.sql            # Full SQL Server schema & seed data
│   └── DiagnoSysDbContext.cs      # EF Core DbContext
├── DTOS/                          # Domain-grouped Request/Response DTOs
│   ├── LabTests/
│   ├── Patients/
│   ├── Payments/
│   ├── Results/
│   └── Users/
├── Enums/
│   └── LabTestType.cs             # LabTestType enum + Pattern 2 extension helpers
├── KnowledgeBase/
│   └── clinic_sop.json            # Local RAG chunks (copied to output directory)
├── Mapping/
│   └── MappingProfile.cs          # AutoMapper entity <-> DTO mappings
├── Models/                        # EF Core database-first entity classes
├── Properties/
│   └── launchSettings.json        # http (5007) and https (7231;5007) profiles
├── Services/
│   ├── ClinicRagService.cs        # Tag/keyword retrieval + Gemini API + SOP fallback
│   ├── IPatientIdGenerator.cs
│   └── PatientIdGenerator.cs      # Sequential PAT-### ID generator
├── wwwroot/
│   └── index.html                 # Integrated web dashboard served at "/"
├── appsettings.json               # Default LocalDB connection string & logging
├── DiagnoSys_API.csproj           # Project file & NuGet packages
├── Program.cs                     # DI, CORS, JSON options, Swagger, static files
├── README.md                      # Getting started & overview
└── UPDATES.md                     # Changelog & verification log
```

---

## 4. Key Architectural Patterns

* **DTO & AutoMapper Boundary:** Controllers accept and return DTOs from `DTOS/` mapped via `Mapping/MappingProfile.cs`, rather than exposing EF Core `Models/` directly.
* **JSON Serialization (`Program.cs`):** Configured with `ReferenceHandler.IgnoreCycles` and `JsonIgnoreCondition.WhenWritingNull`.
* **Pattern 2 Extensible Test Routing (`Enums/LabTestType.cs`):** Maps known specialized result tables (`Cbc = 1`, `Urinalysis = 2`, `Fecalysis = 3`) to endpoints (`/api/Cbc`, `/api/Urinalysi`, `/api/Fecalysi`) while falling back gracefully (`_`) for newly added `LabTestCatalog` entries.
* **Server-Side Patient IDs (`Services/PatientIdGenerator.cs`):** `ClinicPatientsController` generates sequential `PAT-###` IDs server-side with a 3-attempt concurrency retry loop.
* **Resilient RAG AI (`Services/ClinicRagService.cs`):** Scores `KnowledgeBase/clinic_sop.json` chunks by tag/keyword relevance, calls the Gemini API with multi-model failover (`gemini-3.8-flash` -> `gemini-3.5-flash-lite` -> `gemini-4-hydrogen`), and falls back to local SOP retrieval when offline or unconfigured.
* **Zero-Config Hosting (`Program.cs`):** `UseDefaultFiles()` and `UseStaticFiles()` serve `wwwroot/index.html` at `/`, using `window.location.origin` for API calls. `AllowFrontend` CORS permits `localhost:5173`, `localhost:3000`, and `localhost:7001`.

---

## 5. Local Run Reference

* **Default Database:** `(localdb)\MSSQLLocalDB`, database `DiagnoSysDB` (see `appsettings.json`). Note that `Data/DiagnoSysDB.sql` contains hardcoded `C:\Users\Hansel\` file paths in its `CREATE DATABASE` block; create `DiagnoSysDB` with local paths if needed before running the schema/seed statements.
* **Run Commands:** `dotnet restore` then `dotnet run --launch-profile https` (or `dotnet run`).
* **Endpoints:** Dashboard at `https://localhost:7231/` (`http://localhost:5007/`); Swagger UI at `/swagger`.
