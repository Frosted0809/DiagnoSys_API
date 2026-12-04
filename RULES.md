# AI Agent Rules (`RULES.md`)

Behavioral constraints for AI coding agents working in **DiagnoSys_API**.

---

## 1. Strict Database-First Schema
* **Do not** run EF Core Code-First Migrations (`dotnet ef migrations add`, `database update`, etc.) or introduce a `Migrations/` folder.
* **Do not** modify EF Core entity classes in `Models/` or `Data/DiagnoSysDbContext.cs` without also updating `Data/DiagnoSysDB.sql` (or obtaining explicit user approval first).

## 2. DTO & AutoMapper Boundary
* **Never** accept or return EF Core entity classes (`Models/`) directly in controller actions.
* **Always** use dedicated request/response DTOs under `DTOS/` and register their mappings in `Mapping/MappingProfile.cs`.

## 3. Secrets & Configuration Hygiene
* **Never** hardcode or commit API keys (such as `AiSettings:ApiKey`), credentials, or personal/machine-specific connection strings in `appsettings.json`, `appsettings.Development.json`, or source code.
* **Always** rely on .NET User Secrets (`dotnet user-secrets`) or environment configuration for sensitive values.

## 4. Zero-Build Frontend
* **Keep** `wwwroot/index.html` as a zero-build static frontend (HTML5, Tailwind CSS via CDN, and Vanilla JavaScript using `window.location.origin` for API requests).
* **Do not** introduce `npm`, `node_modules`, Vite, React, or other frontend build toolchains unless explicitly requested by the user.
