# DiagnoSys — Clinical Laboratory Management System

**DiagnoSys** is a full-stack Clinical Laboratory Management System built with **ASP.NET Core 8**, **Entity Framework Core (SQL Server)**, a **RAG-powered Clinical AI Assistant (Gemini API)**, and an integrated web dashboard served directly from `wwwroot/index.html`.

---

## Key Features

### 1. RESTful ASP.NET Core 8 Backend
* **Centralized "Magic Number" Logic (`Enums/LabTestType.cs`, `Constants/LabConstants.cs`):** Replaces hardcoded test IDs and status strings with strongly typed C# enums, constants, and extension methods. Uses a **Pattern 2** fallback design so newly added SQL `LabTestCatalog` items (e.g., X-Ray) work automatically without breaking existing controllers.
* **Automated Sequential Patient IDs (`Services/PatientIdGenerator.cs`):** Server-side `PAT-###` generation (`PAT-001` ➔ `PAT-002`, safely rolling over past `PAT-999`) with concurrency retry handling on `POST /api/ClinicPatients`.
* **Optimized Relational Queries:** Uses EF Core `.Include()` / `.ThenInclude()` and `.AsNoTracking()` with AutoMapper DTO projections (`Mapping/MappingProfile.cs`).
* **CORS & Safe JSON Serialization:** Configured with `ReferenceHandler.IgnoreCycles`, null-value omission, and static file hosting (`UseDefaultFiles` / `UseStaticFiles`).

### 2. RAG-Powered Clinical AI Assistant
* **Local Knowledge Base (`KnowledgeBase/clinic_sop.json`):** Stores clinic reference ranges (CBC, Urinalysis, Fecalysis), specimen collection SOPs, and billing/turnaround policies.
* **Grounded Retrieval & Generation (`Services/ClinicRagService.cs`, `Controllers/AiAssistantController.cs`):**
  * `POST /api/AiAssistant/ask` — Answers staff questions strictly from retrieved local SOP passages with explicit source citations.
  * `POST /api/AiAssistant/explain-order/{orderId}` — Fetches a patient's lab order and recorded results, compares them against clinic reference ranges, and outputs a plain-language summary with a non-diagnostic physician disclaimer.
* **Resilient Multi-Model Failover:** Automatically fails over across Gemini models (`gemini-3.8-flash` ➔ `gemini-3.5-flash-lite` ➔ `gemini-4-hydrogen`) on `503`/`429` capacity spikes and degrades gracefully to local SOP retrieval if offline or if no API key is configured.

### 3. Integrated Web Dashboard (`wwwroot/index.html`)
* **Zero-Config Launch:** Served directly by ASP.NET Core at `/` with automatic `window.location.origin` detection (works seamlessly on both `https://localhost:7231` and `http://localhost:5007`).
* **Patients:** Searchable patient registry and registration form without manual ID entry (displays the auto-generated `PAT-###` toast on submit).
* **Lab Orders & AI Summary:** Create lab orders from `LabTestCatalog`, track order status, and trigger one-click AI clinical summaries.
* **Clinic SOP Copilot:** Interactive Q&A panel with quick-prompt chips, cited SOP badges, and active model/fallback indicators.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API** | ASP.NET Core 8 Web API, C# 12 |
| **Database & ORM** | Microsoft SQL Server, Entity Framework Core 8 (Database-First) |
| **Object Mapping & Docs** | AutoMapper, Swagger / OpenAPI |
| **AI / RAG Integration** | Google Gemini API (`gemini-3.8-flash`), Local JSON Knowledge Base, .NET User Secrets |
| **Frontend** | HTML5, Tailwind CSS (CDN), Vanilla JavaScript (Fetch API) |

---

## Project Structure

```text
DiagnoSys_API/
├── Constants/          # Centralized order, payment, and PAT-### constants
├── Controllers/        # RESTful API controllers (Patients, LabTests, CBC, Urinalysis, Fecalysis, Payments, Users, AiAssistant)
├── Data/               # DiagnoSysDbContext (EF Core)
├── DTOS/               # Request/Response DTOs grouped by domain
├── Enums/              # LabTestType enum & Pattern 2 extension helpers
├── KnowledgeBase/      # clinic_sop.json local RAG knowledge base
├── Mapping/            # AutoMapper MappingProfile.cs
├── Models/             # EF Core entity models
├── Services/           # PatientIdGenerator & ClinicRagService
├── wwwroot/
│   └── index.html      # Integrated web dashboard
├── Program.cs          # DI, CORS, Static Files, JSON options, Swagger pipeline
├── CONTEXT.md          # Full architecture & developer extension guide
├── CONTRIBUTING.md     # Team setup & Git branch/PR workflow
├── UPDATES.md          # Finals phase changelog & verification log
└── README.md           # Project overview
```

---

## Getting Started

### Prerequisites
* [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) (or Visual Studio 2022)
* Microsoft SQL Server (Express, Developer, or LocalDB) + SSMS
* *(Optional)* A free Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### 1. Clone & Restore the Database
```bash
git clone https://github.com/frosted0809/diagnosys_api.git
cd diagnosys_api
```
Execute the team's `DiagnoSysDB.sql` script in SQL Server Management Studio (SSMS) to create the database and sample records.

### 2. Configure Local User Secrets (Do Not Edit `appsettings.json`)
Store your local SQL Server connection string and Gemini API key safely using .NET User Secrets (excluded from Git). In Visual Studio, right-click **`DiagnoSys_API` ➔ Manage User Secrets** and paste:

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=YOUR_LOCAL_SQL_SERVER;Database=DiagnoSysDB;Trusted_Connection=True;TrustServerCertificate=True;"
  },
  "AiSettings": {
    "ApiKey": "YOUR_GEMINI_API_KEY_OR_LEAVE_EMPTY",
    "Model": "gemini-3.8-flash"
  }
}
```
*(Leaving `ApiKey` empty is safe—the AI assistant will automatically use the local `clinic_sop.json` fallback.)*

### 3. Run the Application
Press **F5** in Visual Studio or run:
```bash
dotnet run
```
* **Web Dashboard:** `https://localhost:7231` (or `http://localhost:5007`)
* **Swagger API Docs:** `https://localhost:7231/swagger`

---

## API Endpoints Overview

| Domain | Route | Description |
| :--- | :--- | :--- |
| **Patients** | `/api/ClinicPatients` | CRUD operations with automatic server-side `PAT-###` ID generation |
| **Catalog** | `/api/LabTestCatalog` | Manage available laboratory tests and pricing |
| **Orders** | `/api/LabTests` | Create/manage lab orders + `GET /api/LabTests/{id}/result-info` |
| **Results** | `/api/Cbc`, `/api/Urinalysi`, `/api/Fecalysi` | Record and retrieve specialized test results |
| **Billing** | `/api/Payments` | Process partial or full order payments |
| **Users** | `/api/Users` | Manage clinic staff accounts |
| **AI Assistant** | `/api/AiAssistant/ask`, `/api/AiAssistant/explain-order/{id}` | RAG-powered SOP Q&A and lab order clinical summaries |

---

## Team Documentation
* **[CONTEXT.md](./CONTEXT.md)** — Full architecture overview and safe instructions for extending the API, AI knowledge base, and frontend.
* **[CONTRIBUTING.md](./CONTRIBUTING.md)** — Group setup checklist, User Secrets guide, and Git branch/Pull Request workflow.
* **[UPDATES.md](./UPDATES.md)** — Finals phase changelog and verification log.

---

## Known Limitation
* The RAG assistant uses lightweight keyword/tag retrieval over static clinic SOP documents and is strictly informational—it cannot issue medical diagnoses or replace review by a licensed medical technologist or physician.