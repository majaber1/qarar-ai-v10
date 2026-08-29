# Phase 1B — Architecture Verification

**Date:** 2026-08-29/30. Every claim below is tagged with how it was established. Do not treat an "INFERRED" line as equivalent to a "VERIFIED" one.

---

## Canonical deployment declaration

| | Frontend | Backend |
|---|---|---|
| Vercel project | `qarar-ai-v10` (`prj_mlu8LnDKaKbcDe8rLaqvf76M1GD6`) | `qarar-ai-backend` (`prj_IvwUnYgVEcZsY63iPvQkDOCU6ux8`) |
| Canonical production URL | `https://qarar-ai-v10.vercel.app` | `https://qarar-ai-backend.vercel.app` |
| Production commit (as of this audit) | `cfd6484d8f4418b273256da31ffc125b935de723` | same (monorepo) |
| Production deployment ID | `dpl_9A6TbYaTamRaayHvUjbzpTnLCR9k` (promoted) | `dpl_54rrvmYkh92YFgMUfM35YCS4Fq7w` |
| Confirmed live env (2026-08-29T11:39 UTC health check) | `ai_enabled:true, provider:openai, database:postgresql, storage_provider:s3, object_storage:configured` | same, served through frontend proxy |
| Team/account | `20262031` (`team_mLtuSkiJk36yTV2AW8Y9RiZL`), owner `majaber1` | same |

**Important nuance (VERIFIED FROM DEPLOYMENT):** at the time this audit began, the frontend project's `latestDeployment` (per `get_project`) was a build with `target: null` (i.e. **not** promoted to production) — newer in the dashboard than the actual promoted production deployment (`dpl_9A6TbYaTamRaayHvUjbzpTnLCR9k`). Anyone assuming "the newest build in the dashboard = what's live" would be wrong. This is a real, demonstrated instance of the task's concern that "different Vercel deployments are pointing to different backend/config versions."

**Non-canonical Vercel projects found (VERIFIED FROM DEPLOYMENT, do not use):** `backend` (`prj_rPNDpATMtdxEWREBozzmT4nrxMlC`, `live:false`, explicitly called out in a prior QA doc as an accidental temporary project), `qarar-ai`, `qarar-ai-frontend`, `qarar-ai-v8-backend`. Left untouched — documentation-only per project scope (deleting Vercel projects is irreversible and out of scope for a hardening pass).

---

## Root Directory misconfiguration (VERIFIED FROM DEPLOYMENT + live-reproduced)

Both Vercel projects have a dashboard-level "Root Directory" setting (`frontend` for `qarar-ai-v10`, `backend` for `qarar-ai-backend`) that conflicts with the repo-root `vercel.json`'s `buildCommand: "cd frontend && npm ci && npm run build"` (written as if Root Directory were unset). Depending on which `vercel.json` a given deploy attempt picks up, this produces one of two failure modes, **both independently reproduced live in this session**:

- `cd frontend` executed when Root Directory is already `frontend` → Next.js output expected at `frontend/frontend/.next`, not found, build fails.
- `cd frontend && npm ci` executed when Root Directory is already `backend` → `frontend` directory doesn't exist there, `npm ci` fails.

This exact pattern explains the multiple consecutive `ERROR` production deploys found in the Vercel deployment history on the current production commit before one finally succeeded (4 failed frontend deploys, 3 failed backend deploys, per `list_deployments`).

**Fix applied for this session's direct deploys:** used `-A frontend/vercel.json` / `-A backend/vercel.json` explicitly (each subdirectory's own `vercel.json` has no `cd` prefix, matching its Root Directory setting) instead of the ambiguous repo-root `vercel.json`. This is a workaround for manual CLI deploys, not a permanent fix.

**Permanent fix recommended, not applied (needs your confirmation — it's a dashboard settings change on both live projects):** either (a) keep both projects' Root Directory settings as-is and delete/simplify the repo-root `vercel.json` so it can't be picked up ambiguously, or (b) clear both projects' Root Directory settings and rely solely on the repo-root `vercel.json`'s `cd` commands. Not changed in this session per the standing instruction not to modify production-adjacent settings without explicit sign-off.

---

## VERIFIED FROM SOURCE

- Roles: `executive, project_manager, analyst, developer, admin, platform_admin, integration_service` (`backend/app/core/auth.py:16`).
- Role enforcement is real, server-side, dependency-injected (`require_roles(...)`), not a UI-only gate — traced through `cases.py`'s `/approve`, `/transition`, `/analyze` endpoints.
- Self-approval gap existed (creator could approve their own case if they held the executive role) — **fixed this session**, see Security doc.
- Tenant isolation + project-membership visibility tiers (`name_only/viewer/editor/approver`) enforced in `_case_for_tenant()`/`get_project()`.
- Evidence storage: `object_storage.py` picks `S3ObjectStorage` vs `LocalObjectStorage` based on `OBJECT_STORAGE_PROVIDER` env var; evidence-to-case linkage is a real DB foreign key (`KnowledgeSource.case_id`), not session state.
- AI processing: two mechanisms coexist — fully synchronous (`POST /cases/{id}/analyze`) and background-thread-with-SSE-stream (`POST /cases/{id}/analyze-stream`). LLM call timeout is `min(90s,25s)=25s`, well inside Vercel's `maxDuration:300`. Fallback-to-mock on provider failure is real and was observed live (see Root Cause doc, Bug A retest).
- State machine: 13-state transition table (`cases.py:213-223`) enforced server-side with HTTP 409 on illegal transitions; every transition audit-logged.
- Idempotency guard on `/analyze` and `/analyze-stream`: added this session (atomic compare-and-set on `status`), unit-tested locally, **not independently re-tested live** (deliberately not re-run against the AI-analysis endpoint per an explicit instruction to stop retrying that specific blocked path once the model-mismatch issue was identified).

## VERIFIED FROM DEPLOYMENT

- Production health check (2026-08-29T11:39 UTC): frontend and backend both `ready`, S3 configured, Postgres, OpenAI provider live.
- Preview deployment health checks (this session, `qarar-ai-backend-9uo2bs2h4-20262031.vercel.app`): backend `ok`/`ready`, but with three distinct environment-configuration gaps relative to production (see Blocker table below) — none of which are code defects.
- Vercel SSO/"Vercel Authentication" is enabled for both projects' preview deployment URLs (`ssoProtection.deploymentType: "all_except_custom_domains"`), confirmed by direct 302 redirects to `vercel.com/sso-api`. Production custom domains are correctly excluded from this.
- GitHub push access is blocked account-wide (`403`, "Your account is suspended") — confirmed via `gh auth status` and a direct `git push` attempt. This is why all deployment in this session was done via direct `vercel deploy` CLI uploads from the local working tree rather than the normal git-triggered pipeline.

## VERIFIED FROM LIVE TEST

- Full register → login → case creation → real-provider analysis → clarify → re-analyze → role-gated approval (different-person) journey, run end-to-end against the live backend preview via direct API calls (`vercel curl`), using three freshly-registered users (one PM, two executives) in a brand-new tenant (`phase1b-mdr`) — not Case 12, a genuinely new scenario ("Selecting a Managed Cybersecurity/MDR Provider"). Full results in `PHASE-1B-LIVE-REGRESSION.md`.
- Bug A's read-path fix, Bug C (clarify() resilience) fix: both confirmed live on the actual deployed preview, not just locally.
- Unauthenticated access correctly rejected (401/403) across multiple endpoints; non-admin authenticated access to `/api/admin/overview` correctly rejected (403); public health endpoint correctly exposes no secrets.

## INFERRED / NOT VERIFIED

- Whether production's actual `DATABASE_URL` is currently at alembic head (Bug B) — the exact same class of drift was independently found on the *preview* database, which strongly suggests production risk is real, but production itself was not re-checked live in this session (no production DB access requested or used).
- Full browser-based frontend-driven journey (signup through UI, evidence drag-and-drop, approval via clicking, notifications bell, sidebar nav, bilingual error banners) — **blocked entirely by Vercel SSO** on the preview frontend URL; not something I can complete without either a Vercel "Protection Bypass for Automation" secret (declined by you for now) or GitHub access restored so production reflects these fixes.
- Case 12 itself was not re-opened in this session — no credentials for that original tenant were available, and reproducing it was explicitly deprioritized in favor of a genuinely new case per your instructions.

---

## Live preview-environment blocker table (see also the message where this was first delivered)

| # | Blocker | Root cause | Config vs. code | Safe to fix in preview |
|---|---|---|---|---|
| 1 | Evidence upload / clarify() knowledge-fabric write fails | `OBJECT_STORAGE_PROVIDER=local` on preview; Vercel FS read-only | Preview config | Yes, env var only |
| 2 | AI analysis falls back to mock | `AI_MODEL` mismatched with `AI_PROVIDER=gemini` | Preview config | Yes, env var only (already proven — redeployed with `-e AI_MODEL=gemini-3.6-flash`) |
| 3 | Project creation + notifications 500 | Preview DB never migrated past an old revision | Preview config/ops gap | No — requires real DB credential access, deliberately not attempted by me |
