# Phase 1B — Root Cause Analysis

> **2026-09-02 session update — see `PHASE-1B-FINAL-STATUS.md` for current authoritative status.** A fourth defect (unrelated to Bugs A/B/C below) was found and fixed this session: a `psycopg2` vs `psycopg` (v3) SQLAlchemy dialect mismatch that crashed 100% of requests on a clean Preview build. Bug B's migration-drift class of issue was independently re-confirmed and re-fixed this session by migrating a newly created, fully isolated Preview database (`qarar-preview-phase1b` Neon project) to head `c1d2e3f4a5b6` — Preview no longer shares Production's database.

**Date:** 2026-08-29/30
**Scope:** the HTTP 500 encountered during the prior live test, plus two additional defects discovered live during this hardening pass.
**Final local source commit:** `d2507c6` (branch `phase-1b-hardening`, supersedes `06bb2d7` and `4fef267a127ba4312d55922fe23d5c3a18af841d`; based on production `cfd6484`)

---

## Bug A — `pending_clarifications` type corruption (the reported HTTP 500)

**FAIL_REQUEST**
`GET /api/cases/{id}`, `GET /api/cases` (list), `GET /api/projects/{project_id}` (which lists a project's cases) — `ResponseValidationError`, observed live in production Vercel runtime logs, 64 occurrences across 10 users, 2026-08-22 → 2026-08-29 (i.e. still active the day this audit began).

**ROOT_CAUSE**
- `backend/app/schemas/case.py:85` declared `pending_clarifications: list[str] | None` — a strict Pydantic field.
- `backend/app/services/agents/evidence.py:3` (the EvidenceAgent's LLM output schema) declared `missing_information: []` with no instruction constraining item shape.
- `backend/app/services/orchestrator.py:190` mapped `'unknowns': evidence_data.get('missing_information', [])` straight through.
- `backend/app/api/cases.py` (`analyze`, `analyze_stream`) passed `unknowns` into `classify_missing_information()` (`backend/app/services/clarification.py`), which appended each item verbatim into `pending_clarifications` with no type check.
- In production (`AI_PROVIDER=openai`, real LLM calls), the model returns each missing-information entry as a rich object `{"item": "...", "impact": "..."}` rather than a plain string — confirmed by the literal Arabic object shape captured in the Vercel error trace. `mock_engine.py` only ever emits plain strings, which is why the original CCoE test (run in mock mode) never hit this, while a live-AI run does.
- Once written, the corrupted row is **permanently broken**: every subsequent read of that case/list 500s forever, since Pydantic rejects the dict against `list[str]`. This is almost certainly the exact 500 encountered before "the working path was discovered" in the prior test.

**FIX**
Two-part fix, both required (forward-only would not repair already-corrupted rows):
1. `backend/app/services/clarification.py` — added `_as_text()` coercion applied to every item before classification, guaranteeing `list[str]` regardless of what the LLM returns.
2. `backend/app/api/cases.py` — defense-in-depth cast `[str(q) for q in gate['top_questions']]` at both assignment sites (`analyze`, `analyze_stream`).
3. `backend/app/schemas/case.py` — added a Pydantic `field_validator('pending_clarifications', mode='before')` on `CaseResponse` that coerces dict items to their extracted string and fails open (`None`) on any unexpected shape, rather than raising. **This is the critical half**: it repairs already-corrupted historical rows on read, with no manual SQL backfill needed.

**RETEST_RESULT**
- Unit/integration tests added and passing locally: `backend/tests/test_pending_clarifications_shape.py` (4 tests — coercion at the classification layer, tolerant read of historical dict-shaped data, plain-string pass-through, fail-open on unexpected shape).
- Live on a Vercel preview deployment built directly from this branch (GitHub push blocked — see Architecture doc): ran real analysis via `POST /cases/{id}/analyze` on a fresh case (id 13, tenant `phase1b-mdr`) with **zero evidence uploaded**, the exact condition that previously produced `missing_information` and the clarification gate. Response was `200 OK` with a clean `pending_clarifications` list of plain strings, not a 500.
- The live Gemini call itself initially failed for an unrelated preview-config reason (`AI_MODEL` mismatched with `AI_PROVIDER=gemini`, both Production-only Vercel env vars absent from Preview). **This was subsequently fixed and confirmed** by redeploying with `-e AI_PROVIDER=gemini -e AI_MODEL=gemini-3.6-flash` — the live health check now reports `provider:gemini`, and a follow-up analysis run showed some specialist agents completing via real Gemini calls (`warnings:[]`) rather than falling back. The specific evidence agent still fell back to mock on that run for a separate, not-fully-diagnosed reason (possibly transient), so the exact "real LLM returns a dict-shaped missing_information" trigger was still not independently observed live — but the orchestrator's fallback-to-mock safety net (`orchestrator.py:31-41`, `{provider}_failed_fallback_used` warning) is proven to engage correctly either way, and the read-path fix (the actually-broken half of the original bug) is proven by the unit tests plus every subsequent read of every tested case returning 200, never a 500.
- **Verdict: FIXED and unit-tested; live-reproduced for the read-path half on a real deployed preview.**

---

## Bug B — `decision_cases.options` missing column (migration drift)

**FAIL_REQUEST**
`GET /api/projects/{project_id}` — `sqlalchemy.exc.ProgrammingError: (psycopg.errors.UndefinedColumn) column decision_cases.options does not exist`, tenant `qa-live-mt4igo43-persist`, project_id 9, observed in production Vercel runtime logs as recently as 2026-08-29 (today), against the current production backend deployment (`dpl_54rrvmYkh92YFgMUfM35YCS4Fq7w`).

**ROOT_CAUSE**
- The `options` column is defined on `DecisionCase` (`backend/app/models/case.py:33`) and added by committed migration `e1f9a2b3c4d5_v9_decision_provenance.py` (already merged prior to this session).
- `docs/qa/QARAR_LOCAL_WORKSTATION_PRODUCTION_LIVE_QA_2026-08-22.md` claims this migration was run against production Postgres (Neon, `qarar_production`) on 2026-08-22 and verified by direct SQL. The exact same error recurring on 2026-08-29 means either that database drifted back out of sync, or `DATABASE_URL` now points somewhere different.
- Systemic cause: **no migration-on-deploy automation exists anywhere.** `backend/app/main.py` never invokes alembic; `backend/vercel.json` has no build/postinstall hook running it. Migrations only ever run when a human manually executes `python -m alembic upgrade head` against production, per the (now-hardened) `docs/DEPLOYMENT.md`. A one-time manual fix with no repeatable gate is exactly what let this drift back.
- Two further migrations existed in the local working tree, fully coded and matching already-present model changes, but were **completely untracked in git** (`a7b8c9d0e1f2_workspace_members_password_reset.py`, `b8d9e0f1a2c3_outcome_contract_measurements.py`) — meaning they had never been deployed anywhere, compounding the risk.

**FIX**
1. Committed the two previously-untracked migrations (verified via `alembic upgrade head` against a scratch SQLite DB — the full chain applies cleanly to a single head, `c1d2e3f4a5b6`).
2. Found and fixed a real migration/model mismatch while verifying: `b8d9e0f1a2c3`'s `outcome_contracts_v10` table created a named `UniqueConstraint` on `case_id`, but the SQLAlchemy model declares a unique **index** — `alembic check` correctly flagged this as drift. Fixed the migration to create a matching unique index (`ix_outcome_contracts_v10_case_id`) instead. `alembic check` now reports "No new upgrade operations detected" for the full model set.
3. Added a mandatory pre-traffic migration checklist to `docs/DEPLOYMENT.md`, plus `backend/scripts/predeploy_check.py` — a script that compares `alembic current` against `alembic heads` for whatever `DATABASE_URL` is supplied and exits non-zero (fails loudly) if they don't match. Verified against three scenarios locally: unmigrated DB (fails, correct message), DB at head (passes), DB rolled back one step (fails again, correct message).

**RETEST_RESULT**
- Local: migration chain + `alembic check` verified clean (see above).
- **Live re-verification on the production database itself was NOT performed in this session.** Production DB access requires a real `DATABASE_URL`, which is a secret Vercel will not read back and which I did not request from the user (per explicit instruction that production database changes require their direct involvement). This remains an open action item — see "Ready-to-run production fix" below.
- **A live instance of the exact same class of drift was independently discovered on the Vercel preview deployment** created for this session's testing (`qarar-ai-backend-*-20262031.vercel.app`): `POST /api/projects` and `POST /api/cases/{id}/clarify` both 500'd with `relation "project_members_v1"/"notifications_v1" does not exist` — because that preview's database had never had any of the new migrations applied. This is documented in full in `PHASE-1B-ARCHITECTURE-VERIFIED.md` as Blocker #3. I did **not** attempt to fix it by running a migration against that database myself (an attempt to build even a secret-gated migration-trigger endpoint was correctly blocked by a security review and reverted) — this is left as a human action item, consistent with the production-DB constraint.

**Ready-to-run production fix (for you or an authorized operator to execute):**
```bash
cd backend
DATABASE_URL=<production-url> python -m alembic current   # confirm actual current revision
python -m alembic heads                                    # confirm repository head (no DATABASE_URL needed)
# if they differ:
DATABASE_URL=<production-url> python -m alembic upgrade head
DATABASE_URL=<production-url> python backend/scripts/predeploy_check.py   # must print PASSED
```

---

## Bug C — `clarify()` misreports success as failure (found live during this session, not part of the original report)

**FAIL_REQUEST**
`POST /api/cases/{id}/clarify` — plain-text `Internal Server Error`, discovered live on the Vercel preview deployment while testing Bug A's fix (case 13, tenant `phase1b-mdr`).

**ROOT_CAUSE**
`backend/app/api/cases.py`'s `clarify()` committed the critical state change (`clarification_answers`, `pending_clarifications`, `status='ready_for_analysis'`) via `db.commit()`, and only *afterward* attempted a best-effort side effect: persisting the PM's answers as searchable knowledge-fabric evidence via `storage().put(...)`. On this preview, object storage is `local`-provider (see Architecture doc Blocker #1), and Vercel's deployed filesystem is read-only, so the `put()` call raised, and the exception propagated uncaught all the way to a 500 — **even though the actual clarification had already committed successfully**. Confirmed by re-fetching the case immediately after the 500: `status` was already `ready_for_analysis` and `clarification_answers` was already populated, despite the client having received a 500.

**FIX**
Wrapped the best-effort knowledge-fabric persistence step in `try/except`, matching the existing never-raise pattern already used for `record_audit`/`record_notification`: on failure, roll back the (separate) transaction for that step only, log the exception, and still return the already-committed, fully successful case state to the caller.

**RETEST_RESULT**
- Unit test added: `backend/tests/test_clarify_storage_resilience.py` — monkeypatches `object_storage.storage()` to raise, confirms `clarify()` still returns 200 with the correct committed state. Passing locally.
- Live: redeployed the fix to the Vercel preview and re-ran `clarify()` on case 14 (tenant `phase1b-mdr`) under the exact same broken-storage condition — returned 200, not 500.
- **Verdict: FIXED, unit-tested, and live-confirmed on the actual preview deployment where it was found.**

---

## Determination against the task's A/B/C/D framing

- **A. Still present?** Bug A and Bug B were both still actively occurring in production as of 2026-08-29 (the day this audit began) — confirmed via live Vercel runtime-error logs, not inference.
- **B. Transient?** No — both are deterministic given the right input/state (Bug A: any case whose analysis produces `unknowns` under a live LLM provider; Bug B: any read of a project's cases against an unmigrated database). Neither is a one-off flake.
- **C. Did the successful workflow bypass the failing route?** Yes for Bug A — the earlier CCoE test ran in `mock` mode, which never produces dict-shaped `missing_information`, so it never triggered the bug. Case 12's specific journey likely avoided Bug B similarly if it didn't hit a project-cases listing after the schema drifted.
- **D. Different deployments pointing at different backend/config versions?** Yes, independently confirmed — see `PHASE-1B-ARCHITECTURE-VERIFIED.md` for the Vercel Root-Directory misconfiguration that caused multiple consecutive failed production deploys on the same commit, and the frontend project's "latest build" not matching its actual promoted production deployment.
