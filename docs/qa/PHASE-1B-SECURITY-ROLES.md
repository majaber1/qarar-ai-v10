# Phase 1B — Security & Role Enforcement

## Role matrix (VERIFIED FROM SOURCE, `backend/app/core/auth.py`, `backend/app/api/*.py`)

| Role | Can do | Enforced by |
|---|---|---|
| `project_manager` | create/edit case, run analysis, answer clarifications, create actions | `require_roles('project_manager', ...)` |
| `executive` | approve/reject a recommendation, cannot self-approve (fixed this session) | `require_roles('executive')` + creator check |
| `analyst`, `developer` | subset of PM-equivalent operations in specific endpoints | per-endpoint `require_roles(...)` |
| `admin` | tenant-scoped workspace administration | implicit via role list |
| `platform_admin` | cross-tenant `/api/admin/overview` only | `require_platform_admin` |
| `integration_service` | automation/service-to-service paths | per-endpoint |
| unauthenticated | nothing except `/`, `/health`, `/api/health`, `/api/readyz`, `/api/auth/register`, `/api/auth/login`, `/api/auth/password-reset/*`, `/api/auth/logout` | `require_principal`/`require_roles` absence |

## Self-approval guard (fixed this session)

**Before:** `approve()` (`backend/app/api/cases.py`) checked role (`executive`) and case status/option validity, but never compared `principal.subject` to `case.created_by`. An executive who authored their own case could approve it.

**After:**
```python
if x.created_by == principal.subject:
    raise HTTPException(403, 'An executive cannot approve a case they authored')
```
Placed immediately after the existing status-gate check, before any state mutation.

**Verified:**
- Locally: `backend/tests/test_self_approval_guard.py` — case author (with executive role) attempts self-approve → 403; a different executive approves the same case → 200. Both pass.
- Live on the Vercel preview: role-based rejection confirmed (PM attempting approval of any case → 403 "Insufficient role"); different-executive approval confirmed (Khalid approves Sara-authored case 13 → 200, `status: approved`). The identity-based self-approval branch specifically was not independently re-exercised live this session (see Live Regression doc) — its correctness rests on the passing local test plus code review, not a live 403 observed for that exact scenario.

## Public (no-auth) route inventory — confirmed complete

`GET /`, `GET /health`, `GET /api/health`, `GET /api/readyz`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/password-reset/request`, `POST /api/auth/password-reset/confirm`, `POST /api/auth/logout`. Every other route requires `require_principal` or `require_roles`. No exceptions found in a full source read of `backend/app/main.py` and every router module.

Live-confirmed this session:
- `GET /api/health` (no auth header) → 200, body contains version/provider/database/storage flags only — **no secrets, no internal paths, no stack traces**.
- `GET /api/cases` (no auth header) → 401 `{"detail":"Authentication required"}`.
- `GET /api/admin/overview` (no auth header) → 403 `{"detail":"Platform administrator role required"}` (this endpoint returns 403 rather than 401 even when unauthenticated — existing behavior, not a new gap; it still correctly denies access, just doesn't distinguish "not logged in" from "logged in but wrong role").
- `GET /api/admin/overview` (authenticated as `project_manager`) → 403, same message — confirms the role check, not just the auth-presence check.
- `GET /api/ai/catalog` (authenticated as `project_manager`) → 200 — confirms ordinary authenticated (non-admin) endpoints work correctly for non-admin roles, i.e. the admin gate is role-specific, not a blanket auth failure.

## `/developer` and `/api/admin` protection

- `backend/app/api/admin.py` mounts at `/api/admin`, guarded by `require_platform_admin` (`admin.py:4,14`), included in `main.py`. Only one endpoint, `GET /overview`. Live-confirmed 403 for both unauthenticated and non-platform_admin authenticated callers (above).
- `frontend/app/developer/page.tsx` has no client-side auth gate of its own, but every backend call it makes is individually protected server-side (confirmed by source read + the live checks above): `/api/health`/`/api/readyz` are intentionally public probes with no sensitive data; `/api/ai/catalog` and `/api/cases` require a valid session and are tenant/membership-filtered. **No system internals are exposed to an unauthenticated visitor of `/developer` today.** This was not independently re-tested via the actual `/developer` page in a browser this session (SSO-blocked on preview; not re-verified against production either) — the conclusion rests on the backend endpoint checks above plus the source-code audit, not a fresh screenshot.

## Membership visibility tiers (VERIFIED FROM SOURCE, not independently live-tested this session)

`name_only`, `viewer`, `editor`, `approver` access levels on `ProjectMember`, enforced in `get_project()` (`workspace.py:246-263`) and `_case_for_tenant()` (`cases.py:96-114`). Non-members of a project get metadata-only responses (`{id, name, status, visibility:'name_only'}`), not a 404 that would inconsistently leak existence. Project creation itself was blocked on the live preview by the migration-drift issue (see Root Cause / Architecture docs), so this tier system could not be independently re-exercised live this session; it is documented here as source-verified only.
