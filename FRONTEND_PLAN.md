# DiagnoSys Frontend Redesign & Architecture Plan

## 1. Goal & Scope

Redesign and build the complete static frontend for **DiagnoSys** (Clinical Laboratory Management System) served directly from ASP.NET Core 8 (`wwwroot/`), unifying:

1. **Full clinical workflow parity** with the previous Flask/Bootstrap version (`C:\sbarrera\Diagnostic Clinic Database`), including patient demographics, lab ordering, specialized CBC / Urinalysis / Fecalysis record sheets, printable diagnostic reports, patient billing statements / receipts, and test catalog administration.
2. **Full integration with the current `DiagnoSys_API` REST endpoints**, including server-side `PAT-###` ID generation, Pattern 2 extensible result routing (`/api/LabTests/{id}/result-info`), Payments ledger (`/api/Payments`), Staff Users directory (`/api/Users`), and the RAG-powered Clinical AI Assistant (`/api/AiAssistant/ask` and `/api/AiAssistant/explain-order/{orderId}`).
3. **Zero-build static compliance (`RULES.md`)**: HTML5, Tailwind CSS (CDN), custom CSS design tokens, and modular Vanilla JavaScript (native ES modules) using `window.location.origin` by default, with zero `npm`, `node_modules`, or build toolchains.
4. **Tailored clinical design craft (`gemini-frontend-design`)**: Opening directly into the live laboratory workspace (no marketing hero banner), crisp ceramic-and-surgical-teal visual identity, disciplined typography with `tabular-nums`, inline SVG iconography, zero decorative clutter, print-ready clinical sheets, and responsive desktop + mobile layouts.

---

## 2. User Review Required & Open Questions

> [!IMPORTANT]
> **Backend DTO Mapping Note (`LabTestCatalog`):**
> During inspection of `DiagnoSys_API`, `CreateLabTestCatalogDto` and `UpdateLabTestCatalogDto` define the price field as `StandardPrice`, whereas `Models/LabTestCatalog.cs` and `LabTestCatalogDto` define it as `Price`, and `Mapping/MappingProfile.cs` uses a default mapping without `.ForMember(...)`.
> - The frontend will send `standardPrice` on `POST`/`PUT` and read `price` on `GET` to match the current DTOs.
> - **Question:** Would you like us to leave the backend untouched during frontend implementation, or also add the AutoMapper `.ForMember(d => d.Price, o => o.MapFrom(s => s.StandardPrice))` fix in `Mapping/MappingProfile.cs`?

> [!NOTE]
> **Static File Organization in `wwwroot/`:**
> To keep the full-featured SPA maintainable without a build step, we propose splitting the frontend into `wwwroot/index.html` plus clean static files under `wwwroot/css/app.css` and `wwwroot/js/*.js` (loaded via native `<script type="module">`). ASP.NET Core's `UseStaticFiles()` serves these automatically with zero configuration changes. Please confirm if you prefer this modular structure or a single monolithic `wwwroot/index.html`.

> [!NOTE]
> **Authentication / Role Switching:**
> `UsersController` currently provides CRUD for clinic staff accounts (`Admin`, `Staff`, `Patient`) without a login/JWT endpoint. In this plan, **Staff Accounts** will be managed under the Administration section without a blocking login screen. Let us know if you want a lightweight client-side role switcher or prefer full open access for clinic staff.

---

## 3. Visual Direction & Design System (`gemini-frontend-design`)

### 3.1 Aesthetic Concept: Clinical Precision (Ceramic & Surgical Teal)
Inspired by modern laboratory instrumentation and clinical diagnostic reports: high-clarity ceramic white work surfaces, cool mineral-tinted canvas, fine hairline separators, and a single authoritative surgical teal accent.

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F4F7F8` | Application backdrop |
| `--bg-surface` | `#FFFFFF` | Primary workspace sheets, tables, forms, modals |
| `--bg-subtle` | `#ECF2F3` | Table header tint, secondary panels, active nav hover |
| `--border-hairline` | `#D7E2E5` | `1px` structural dividers (replaces nested card cages) |
| `--text-primary` | `#0F1F24` | Primary headings, patient names, clinical values |
| `--text-muted` | `#4A626A` | Secondary labels, metadata (WCAG AA > 6:1 contrast) |
| `--accent` | `#0D6E6E` | Primary actions, active navigation, focus rings |
| `--accent-hover` | `#095454` | Hover state for primary buttons |
| `--accent-soft` | `#E6F4F4` | Active sidebar item tint, subtle highlight |
| `--status-ok` | `#15803D` / `#ECFDF3` | Completed, Paid, Normal range |
| `--status-warn` | `#B45309` / `#FFFBEB` | Pending, In Progress, Borderline |
| `--status-alert` | `#B91C1C` / `#FEF2F2` | Cancelled, Refunded, Out-of-range, Error |

### 3.2 Typography & Layout Discipline
- **Font Pairing (2 families max):**
  - `Plus Jakarta Sans` (600, 700) for brand wordmark and primary page/section headings.
  - `Inter` (400, 500, 600) for clinical tables, form controls, and body copy.
  - `font-variant-numeric: tabular-nums` applied to all Patient IDs (`PAT-###`), Order IDs, lab measurements, currency (`₱`), and dates (no 3rd monospace font).
- **4-Step Dense Dashboard Scale (zero `< 13px` above the fold):**
  - Page `<h1>`: `24px` (`1.5rem`, semibold, `-0.025em` tracking)
  - Section `<h2>`: `17px` (`1.0625rem`, semibold, `-0.015em` tracking)
  - Body / Table / Inputs: `14px` (`0.875rem`)
  - Meta / Table Headers (sentence case): `13px` (`0.8125rem`)
- **Anti-Clutter Guardrails:**
  - Opens directly into live clinical data (zero marketing hero banner).
  - Zero pre-heading eyebrows/kickers, zero decorative non-interactive chips or badges, zero nested card-in-card boxes, zero em-dashes in UI copy.
  - Uniform `1.5px`-stroke inline SVG icons replacing all legacy emojis.
  - Explicit CSS transitions (`160ms cubic-bezier(0.22, 1, 0.36, 1)` on `background-color`, `border-color`, `color`, `transform`, `opacity`; never `transition: all`), honoring `@media (prefers-reduced-motion: reduce)`.

---

## 4. Information Architecture & Legacy-to-Modern Mapping

```mermaid
flowchart LR
    Shell["DiagnoSys App Shell (Sidebar + Topbar)"] --> Overview["Dashboard Overview"]
    Shell --> Patients["Patients Directory & Charts"]
    Shell --> Orders["Lab Orders Queue"]
    Shell --> Results["Lab Results (CBC / Urinalysis / Fecalysis)"]
    Shell --> Billing["Billing & Payments"]
    Shell --> Catalog["Test Catalog"]
    Shell --> Staff["Staff Accounts"]
    Shell --> Copilot["Clinic SOP Copilot (RAG)"]

    Orders -. "Pattern 2 /result-info" .-> Results
    Orders -. "POST /explain-order/{id}" .-> Copilot
    Patients -. "Patient Statement" .-> Billing
```

| Legacy View (`Diagnostic Clinic Database`) | New DiagnoSys SPA Module | Backing API Endpoints |
| :--- | :--- | :--- |
| `menu.html` | **Dashboard Overview** (Live metrics, quick actions, pending lab queue, recent results) | Aggregated from `/api/ClinicPatients`, `/api/LabTests`, `/api/Payments`, `/api/Cbc`, `/api/Urinalysi`, `/api/Fecalysi` |
| `patient_info.html`, `add_patient.html`, `edit_patient.html` | **Patients** (Searchable directory with derived Last Visit & Tests Taken, Register/Edit slide-over drawer, Delete confirmation, quick links to New Order & Billing Statement) | `GET/POST/PUT/DELETE /api/ClinicPatients` |
| `orders.html`, `add_order.html`, `edit_order.html`, `add_result.html` | **Lab Orders** (Create order with optional "Enter result now" continuation, status filter tabs, inline status update, Pattern 2 `/result-info` routing to enter/view result, AI Clinical Summary drawer) | `GET/POST/PUT/DELETE /api/LabTests`, `GET /api/LabTests/{id}/result-info`, `POST /api/AiAssistant/explain-order/{orderId}` |
| `cbc_records.html`, `cbc_result.html`, `edit_cbc.html` | **Lab Results > CBC** (Full 12-parameter table with SOP reference-range flags, Create/Edit modal, Print-ready CBC Report sheet) | `GET/POST/PUT/DELETE /api/Cbc` |
| `urinalysis_records.html`, `ua_result.html`, `edit_urinalysis.html` | **Lab Results > Urinalysis** (9-parameter table, Create/Edit modal, Print-ready Urinalysis Report sheet) | `GET/POST/PUT/DELETE /api/Urinalysi` |
| `fecalysis_records.html`, `fa_result.html`, `edit_fecalysis.html` | **Lab Results > Fecalysis** (8-parameter table, Create/Edit modal, Print-ready Fecalysis Report sheet) | `GET/POST/PUT/DELETE /api/Fecalysi` |
| `billing.html` | **Billing & Payments** (Payments ledger CRUD + Patient Billing Statement & Printable Receipt with itemized test prices in `₱` and payment balance) | `GET/POST/PUT/DELETE /api/Payments`, `/api/LabTests`, `/api/LabTestCatalog` |
| `tests.html`, `edit_test.html` | **Test Catalog** (Manage test names, descriptions, and prices in `₱`) | `GET/POST/PUT/DELETE /api/LabTestCatalog` |
| *(New in DiagnoSys_API)* | **Staff Accounts** (Manage clinic users and roles: `Admin`, `Staff`, `Patient`) | `GET/POST/PUT/DELETE /api/Users` |
| *(New in DiagnoSys_API)* | **Clinic SOP Copilot (RAG)** (Grounded Q&A against `clinic_sop.json`, quick SOP prompts, model & fallback status, cited sources) | `POST /api/AiAssistant/ask` |

---

## 5. Proposed File Structure (`wwwroot/`)

All files are pure static assets served directly by ASP.NET Core 8:

```text
wwwroot/
├── index.html                  # App shell: sidebar nav, compact top bar, view mount, modals, print container
├── css/
│   └── app.css                 # Design tokens (:root), typography rules, transitions, @media print clinical sheets
└── js/
    ├── api.js                  # Fetch wrapper (window.location.origin), error parsing, typed endpoint helpers
    ├── store.js                # Centralized in-memory state + sync loader + derived selectors (last visit, billing totals)
    ├── ui.js                   # Shared UI primitives: toast notifications, modal/drawer controller, SVG icon map, formatters (₱, dates, SOP range flags)
    ├── print.js                # Print-ready generators for CBC / Urinalysis / Fecalysis Clinical Reports & Patient Billing Receipts
    ├── views/
    │   ├── dashboard.js        # Live operational overview, pending queue, quick actions
    │   ├── patients.js         # Patient directory, search, register/edit drawer, delete
    │   ├── orders.js           # Lab orders table, status filter, create/edit, Pattern 2 result routing, AI Order Summary drawer
    │   ├── results.js          # Unified Lab Results hub with segmented switch (CBC | Urinalysis | Fecalysis), CRUD forms, report preview
    │   ├── billing.js          # Payments ledger CRUD + Patient Statement & Printable Receipt view
    │   ├── catalog.js          # Lab Test Catalog CRUD
    │   ├── staff.js            # Clinic Staff / Users CRUD
    │   └── copilot.js          # Clinic SOP Copilot (RAG) chat/Q&A interface
    └── app.js                  # Hash-based router (#/dashboard, #/patients, ...), shell bindings, initial API sync
```

---

## 6. Key UX & Clinical Workflow Details

### 6.1 Navigation & Responsive Shell
- **Desktop (`>= 1024px`):** Fixed `248px` left sidebar grouped cleanly by workflow (`Workspace`, `Clinical Lab`, `Administration`, `AI Assistant`) with a crisp **DiagnoSys** wordmark. Single-line `60px` top bar displaying current view title, global quick search, API connection status dot (with clickable Settings popover to override API base URL if needed), and one contextual primary action button.
- **Mobile (`390x844`):** Collapsible slide-over navigation drawer, horizontally scrollable data tables with sticky first column where needed, full-width bottom/slide-over form drawers, zero horizontal page overflow.

### 6.2 Reference-Range Clinical Highlighting (SOP-Grounded)
When viewing CBC, Urinalysis, or Fecalysis results, values are compared client-side against the clinic's `KnowledgeBase/clinic_sop.json` reference ranges (e.g., Hemoglobin sex-aware `13.5-17.5` M / `12.0-15.5` F g/dL, WBC `4.5-11.0`, Platelets `150-450`, Urine pH `4.5-8.0`, Specific Gravity `1.005-1.030`). Out-of-range values receive a clear semantic indicator (`High` / `Low` / `Abnormal`), while preserving a physician consultation disclaimer on every report.

### 6.3 Seamless Order-to-Result Flow
Mirrors the legacy app's intuitive intake flow:
1. Staff creates a Lab Order (`POST /api/LabTests`).
2. A prompt/action offers **"Enter Result Now"** if `GET /api/LabTests/{id}/result-info` returns `hasSpecializedResultTable: true`.
3. Submitting the specialized result (`POST /api/Cbc`, `/api/Urinalysi`, or `/api/Fecalysi`) optionally offers to mark the Lab Order status as `Completed` (`PUT /api/LabTests/{id}`) in one click.
4. For future catalog tests without a specialized table (`hasSpecializedResultTable: false`), the UI handles them gracefully without errors, displaying a clear status note per Pattern 2.

### 6.4 Print-Ready Clinical Reports & Billing Receipts
- Clicking **View Report** on any CBC, Urinalysis, or Fecalysis record opens a structured clinical report sheet showing Clinic Header, Patient Demographics (`PAT-###`, Name, Age/Sex, Order Date), two-column parameter grid with units & reference ranges, optional AI Plain-Language Summary, physician disclaimer, and a **Print Report** button (`window.print()`).
- Clicking **Billing Statement** on any patient opens an itemized receipt showing all ordered tests, unit prices (`₱`), total billed, recorded payments, remaining balance, and a **Print Receipt** button.
- `@media print` hides all navigation chrome, modals backdrop, and action buttons so the printed page is a clean clinical document.

---

## 7. Implementation Sequence (Post-Approval)

1. **Foundation & Design System**: Create `wwwroot/css/app.css`, `wwwroot/js/api.js`, `wwwroot/js/store.js`, `wwwroot/js/ui.js`, and the new `wwwroot/index.html` shell.
2. **Core Clinical Modules**: Implement `dashboard.js`, `patients.js`, and `orders.js` (including Pattern 2 `/result-info` and AI order explanation).
3. **Specialized Lab Results & Print Engine**: Implement `results.js` (CBC, Urinalysis, Fecalysis CRUD + reference range flags) and `print.js` (printable clinical reports).
4. **Billing, Administration & RAG Copilot**: Implement `billing.js` (Payments ledger + Patient printable receipt), `catalog.js`, `staff.js`, and `copilot.js`.
5. **Visual & Functional Verification**: Start `DiagnoSys_API`, verify all CRUD flows against live endpoints, test print layout, and inspect rendered desktop (`1440x900`) and mobile (`390x844`) screenshots against the `gemini-frontend-design` checklist.

---

## 8. Verification Plan

### Automated / Build Checks
- Run `dotnet build` to verify the ASP.NET Core project compiles cleanly and static assets in `wwwroot/` are served without issues.
- Verify zero console errors and zero broken asset/module requests when loading `/`.

### Live Browser & Visual Verification
- Start the API (`dotnet run`) and open the dashboard in the browser.
- Test end-to-end flows:
  1. Register a new patient (confirm `PAT-###` auto-generation), edit patient, search patient.
  2. Create a lab order, verify Pattern 2 `/result-info`, record a CBC/Urinalysis/Fecalysis result, edit result, preview printable report, and run AI Clinical Summary.
  3. Record a payment, open a Patient Billing Statement, and verify itemized `₱` totals.
  4. Add/edit a Test Catalog item and Staff User.
  5. Ask a question in Clinic SOP Copilot and verify grounded answer + cited sources.
- Inspect desktop (`1440x900`, opening viewport + scrolled) and mobile (`390x844`) views for typography hierarchy, single-line header, WCAG AA contrast, zero horizontal overflow, and zero decorative clutter.
