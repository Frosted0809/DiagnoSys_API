[diagnosys_github_readme (1).md](https://github.com/user-attachments/files/35868110/diagnosys_github_readme.1.md)
# DiagnoSys — Clinical Laboratory Management System

**DiagnoSys** is a full-stack Clinical Laboratory Management System built with **ASP.NET Core 8**, **Entity Framework Core (SQL Server)**, a **RAG-powered Clinical AI Assistant (Gemini API)**, and a lightweight responsive web dashboard.

---

## Key Features

### 1. RESTful ASP.NET Core 8 Backend
* **Centralized "Magic Number" Logic (`Enums/LabTestType.cs`, `Constants/LabConstants.cs`):** Replaces scattered hardcoded test IDs with strongly typed C# enums and extension methods while preserving numeric foreign keys in API payloads. Uses a **Pattern 2** fallback design so newly added SQL `LabTestCatalog` items (e.g., X-Ray) work automatically without breaking existing controllers.
* **Automated Sequential Patient IDs (`Services/PatientIdGenerator.cs`):** Server-side `PAT-###` generation (`PAT-001` ➔ `PAT-002`, rolling over cleanly past `PAT-999`) with concurrency retry handling on `POST /api/ClinicPatients`.
* **Optimized Relational Queries:** Uses EF Core `.Include()` / `.ThenInclude()` and `.AsNoTracking()` with AutoMapper DTO projections.
* **CORS & Safe JSON Serialization:** Configured for local web frontends with `ReferenceHandler.IgnoreCycles` and null-value omission.

### 2. RAG-Powered Clinical AI Assistant
* **Local Knowledge Base (`KnowledgeBase/clinic_sop.json`):** Stores clinic reference ranges, specimen collection SOPs, and billing/turnaround policies.
* **Grounded Retrieval & Generation (`Services/ClinicRagService.cs`, `Controllers/AiAssistantController.cs`):**
  * `POST /api/AiAssistant/ask` — Answers staff questions strictly from retrieved local SOP passages with explicit source citations.
  * `POST /api/AiAssistant/explain-order/{orderId}` — Fetches a patient's lab order and recorded results, compares them against clinic reference ranges, and outputs a plain-language summary with a non-diagnostic physician disclaimer.
* **Resilient Failover:** Automatically fails over across Gemini models (`gemini-3.8-flash` ➔ `gemini-3.5-flash-lite` ➔ `gemini-4-hydrogen`) on `503`/`429` capacity spikes and degrades gracefully to local SOP retrieval if offline.

### 3. Web Frontend Dashboard (`diagnosys_frontend.html`)
* **Patients:** Searchable patient registry and registration form without manual ID entry (displays the auto-generated `PAT-###` on submit).
* **Lab Orders & AI Summary:** Create lab orders from `LabTestCatalog`, track order status, and trigger one-click AI clinical summaries.
* **Clinic SOP Copilot:** Interactive Q&A panel with quick-prompt chips, cited SOP badges, and active model indicator.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API** | ASP.NET Core 8 Web API, C# 12 |
| **Database & ORM** | Microsoft SQL Server, Entity Framework Core 8 (Database-First) |
| **Object Mapping & Docs** | AutoMapper, Swagger / OpenAPI |
| **AI / RAG Integration** | Google Gemini API (`gemini-3.8-flash`), Local JSON Knowledge Base, .NET User Secrets |
| **Frontend** | HTML5, Tailwind CSS, Vanilla JavaScript (Fetch API) |

---

## Project Structure

```text
DiagnoSys_API/
├── Constants/          # Centralized order, payment, and ID format constants
├── Controllers/        # RESTful API controllers (Patients, LabTests, CBC, Urinalysis, Fecalysis, Payments, Users, AiAssistant)
├── Data/               # DiagnoSysDbContext (EF Core)
├── DTOS/               # Request/Response DTOs grouped by domain
├── Enums/              # LabTestType enum & Pattern 2 extension helpers
├── KnowledgeBase/      # clinic_sop.json local RAG knowledge base
├── Mapping/            # AutoMapper MappingProfile.cs
├── Models/             # EF Core entity models
├── Services/           # PatientIdGenerator & ClinicRagService
├── Program.cs          # DI, CORS, JSON options, Swagger pipeline
├── UPDATES.md          # Finals phase changelog & verification log
└── diagnosys_frontend.html
```

---

## Getting Started

### Prerequisites
* [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
* Microsoft SQL Server (LocalDB or SQL Server Express)
* A free Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### 1. Configure Database & User Secrets
Update `DefaultConnection` in `appsettings.json` to point to your SQL Server instance, then store your Gemini API key securely using .NET User Secrets (never commit API keys to Git):

```bash
cd DiagnoSys_API
dotnet user-secrets init
dotnet user-secrets set "AiSettings:ApiKey" "YOUR_GEMINI_API_KEY"
dotnet user-secrets set "AiSettings:Model" "gemini-3.8-flash"
```

### 2. Run the Backend API
```bash
dotnet run
```
The API launches at:
* **HTTP:** `http://localhost:5007` (Swagger: `http://localhost:5007/swagger`)
* **HTTPS:** `https://localhost:7231`

### 3. Open the Frontend
Serve `diagnosys_frontend.html` via VS Code **Live Server** (or `npx serve .` on port `5173` / `3000` to match the CORS policy in `Program.cs`) and ensure the top-right API URL points to `http://localhost:5007`.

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

## Known Limitation
* The RAG assistant uses lightweight keyword/tag retrieval over static clinic SOP documents and is strictly informational—it cannot issue medical diagnoses or replace review by a licensed medical technologist or physician.
