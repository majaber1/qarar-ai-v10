# Qarar CCoE Live Test — 2026-08-28

## Test scope

- Tenant: `ufuq-ccoe-2026` / شركة أفق الرقمية القابضة
- Project: تأسيس مركز التميز السحابي CCoE 2026
- Decision: هل تعتمد الشركة تأسيس مركز تميز سحابي CCoE؟
- Operator: ليان الحربي (`project_manager`)
- Approver: خالد المنصور (`executive`)
- Evidence: five project-linked DOCX/XLSX/PDF files in the isolated `Qarar-Test-Data` staging folder
- Runtime: local frontend and backend; analysis source explicitly reported as `mock`

## Outcome

The executive formally approved `hybrid_approach` with an implementation owner of
نورة القحطاني — الرئيس التنفيذي للتقنية and a target date of 2027-01-01.

Final deterministic mock-mode ranking:

| Rank | Option | Score |
|---:|---|---:|
| 1 | Hybrid CCoE | 87.60 |
| 2 | Full internal CCoE | 79.00 |
| 3 | Maintain status quo | 58.65 |

The hybrid option remained first in all five sensitivity scenarios. Approval automatically
created three implementation actions.

## Defects found and disposition

| ID | Area | Observed behavior | Disposition |
|---|---|---|---|
| CCOE-001 | Signup/session API | Registration returned `Not Found` when `QARAR_BACKEND_URL` was the backend root. | Fixed: session routes normalize root and `/api` forms. |
| CCOE-002 | General API proxy | Login succeeded but dashboard data requests went to `/cases` instead of `/api/cases`. | Fixed: catch-all Qarar proxy normalizes backend API base. |
| CCOE-003 | Deployment health | A backend URL already ending in `/api` could become `/api/api/readyz`. | Fixed: health route normalizes the API base. |
| CCOE-004 | Option intelligence | Table/header fragments such as `High High CIO` were proposed as concrete options and preselected. | Fixed: unlabeled concrete candidates must end in a product/category hint; 25 related tests pass. |
| CCOE-005 | Mock analysis | Mock scores were positional (92/86/80 for every criterion), so the first option always won. | Fixed: criterion- and option-specific profiles plus recomputation on re-analysis; dedicated regression tests pass. |
| CCOE-006 | Evidence plan | Roadmap, strategy, stakeholder, and some risk evidence were reported missing/weak despite relevant uploaded content. | Open: evidence-plan taxonomy/keyword mapping needs a separate extraction calibration pass. |
| CCOE-007 | Executive cost card | The executive brief displays `$0.000` although the evidence model uses SAR and contains three-year costs. | Open: structured financial extraction and SAR currency rendering are not connected to this card. |
| CCOE-008 | Local analysis fidelity | Specialist summaries remain generic in `mock` mode. | Expected limitation: connect/configure a real supported LLM provider for production-quality narrative analysis. |
| CCOE-009 | Branding | Header still uses the letter-mark rather than the supplied graphical logo. | Open: logo asset and placement were not present in the tested build. |
| CCOE-010 | Password recovery | Signup/login works, but no end-user forgot-password journey is exposed in the tested login page. | Open: implement tokenized recovery and delivery before production release. |

## Verification

- Registration, login, tenant isolation context, project creation, multi-file upload, trust classification,
  option confirmation, analysis, sensitivity results, executive role gate, formal approval, and automatic
  action creation were exercised through the browser.
- Uploaded artifacts were rendered and visually inspected before upload.
- Passwords are intentionally excluded from this report.

## Multi-tenant maturity extension

- Five isolated test tenants, ten role-diverse users, and ten approved decisions were exercised.
- Cross-tenant project and case reads returned 404 for every tested pair.
- Executive analysis and project-manager approval attempts returned 403 as expected.
- Added `project_members_v1` with `name_only`, `viewer`, `editor`, and `approver` access levels.
- Added project member listing/upsert endpoints and a restricted frontend project view.
- A non-member now receives only `{id, name, status, visibility: name_only}`; explicit membership is required for details.
- Backend regression suite remains green: 121 tests passed.
