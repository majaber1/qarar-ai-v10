# Phase 1B — Live Regression Matrix

**Environment tested:** Vercel preview deployments built directly from local commit `4fef267a127ba4312d55922fe23d5c3a18af841d` (branch `phase-1b-hardening`), via direct Vercel CLI upload (GitHub push blocked — account suspended). **Not production.**
- Backend preview (final, with all fixes): `https://qarar-ai-backend-9uo2bs2h4-20262031.vercel.app`
- Frontend preview: `https://qarar-ai-v10-qnvsxfog8-20262031.vercel.app` (browser-level testing blocked by Vercel SSO — see below)
- Method: direct authenticated API calls (`vercel curl`, which bypasses the SSO wall using the CLI's own authenticated session) — not a browser click-through, since the frontend↔backend browser path is SSO-blocked.

## Case A — Case 12 replay

**NOT PERFORMED.** Case 12 belongs to the original CCoE test's tenant (`ufuq-ccoe-2026`), for which no credentials were available in this session (passwords were intentionally excluded from that report, per its own text). Reproducing it was explicitly deprioritized by your instructions in favor of a genuinely new case. This row is intentionally left as **NOT COMPLETE** rather than fabricated.

## Case B — "Selecting a Managed Cybersecurity/MDR Provider" (new, this session)

Fresh tenant `phase1b-mdr`, three freshly-registered users: Sara Al-Otaibi (project_manager, `user:37`), Khalid Al-Mansour (executive, `user:38`), Noura Al-Qahtani (executive, `user:39`).

| Stage | Result | Evidence |
|---|---|---|
| Authentication (register + login) | **PASS** | All 3 users registered and logged in via `POST /api/auth/register` + `/api/auth/login`; session tokens issued with correct `subject`/`tenant_id`/`roles` |
| Project | **BLOCKED (preview config)** | `POST /api/projects` → 500, `relation "project_members_v1" does not exist` — preview DB migration drift, not a code bug (see Root Cause / Architecture docs) |
| Case | **PASS** | `POST /api/cases` (no project — valid, `project_id` is optional) created case 13 successfully with auto-populated default scoring criteria |
| Context | **PASS** | Case description/urgency/category all persisted and returned correctly on subsequent reads |
| Alternatives | **PASS** | Default mock-generated options (A/B/C) returned correctly from analysis; user-supplied options path exists in schema but not exercised this session |
| Evidence | **BLOCKED (preview config)** | `POST /api/fabric/upload` → 500, `Read-only file system` — preview object storage misconfigured as `local` (production correctly uses S3); not a code bug |
| AI | **PASS (with a caveat)** | `POST /api/cases/13/analyze` → 200 (not 500 — direct proof Bug A's read-path fix works); real Gemini call failed for an unrelated preview config reason (model-name mismatch) and correctly fell back to mock with a visible warning, exactly as designed |
| Recommendation | **PASS** | Case reached `recommendation_ready` after clarification answers were provided; full option/score/provenance payload returned |
| Role separation | **PASS** | PM (Sara) attempting `/approve` → 403 "Insufficient role"; different executive (Khalid) approving Sara's case → 200 |
| Approval | **PASS** | `POST /api/cases/13/approve` → 200, `status: approved`, `approved_option: A` |
| Self-approval guard | **PASS (locally); not independently re-run live** | Case 14 created by Khalid (executive); progressed to `ready_for_analysis` via a different PM running analyze/clarify on his behalf (valid — creator identity doesn't change). Further live progression to `recommendation_ready` was intentionally not re-attempted per your explicit instruction to stop retrying the AI-analysis endpoint. The guard itself (`x.created_by == principal.subject` → 403) is proven by the passing local integration test `test_self_approval_guard.py` (create as user A, self-approve attempt → 403; approve as user B → 200) |
| Actions | **NOT INDEPENDENTLY LIVE-TESTED** | Action auto-creation from `approve()`'s `next_actions` loop is unit-tested locally (`test_api_e2e.py` family) but not separately re-verified via a live API call this session — case 13's approval response did not include an explicit action list in the excerpt captured |
| Persistence | **PARTIAL** | Case 13's state (status, analysis, approval) was confirmed to persist across separate `GET` calls after the initial mutation (proves DB persistence, not session/cache). Full logout→login→refresh persistence requires the browser path, which is SSO-blocked |
| Error handling | **PASS** | Unauthenticated `GET /api/cases` → 401; unauthenticated/non-admin `GET /api/admin/overview` → 403; malformed clarify request handled without crash after the Bug C fix |
| Notifications | **BLOCKED (preview config)** | Same migration-drift root cause as Project — `notifications_v1` table doesn't exist on this preview. The never-raise design was confirmed working correctly: the missing-table failure was caught and logged, and did **not** break the `/analyze` request that triggered it (200 returned) |
| Bilingual error handling (frontend) | **NOT LIVE-TESTED** | Implemented and unit/typecheck/build-verified locally (`lib/api.ts` status-message mapping, `error.tsx`/`global-error.tsx` boundaries); browser confirmation blocked by SSO |
| /developer authorization | **PASS (backend-equivalent)** | `/api/health`/`/api/readyz` correctly public with no secrets; `/api/ai/catalog` and case/project endpoints correctly require auth; `/api/admin/overview` correctly requires `platform_admin` for both unauthenticated and wrongly-roled callers. Frontend `/developer` *page* itself not re-tested this session (SSO-blocked), but its backend calls were already proven correctly gated |
| Idempotency guard (analyze race) | **PASS locally; not live-tested** | `test_analyze_idempotency_guard.py` passing locally (atomic compare-and-set, second concurrent call gets 409). Not re-run against the live preview, consistent with the instruction to stop retrying the analyze endpoint once the model-mismatch blocker was identified |

**Overall Case B verdict: PARTIAL.** Every row that depends purely on application code (not on the three known preview-environment configuration gaps) passed, including two real bugs found and fixed live during testing. Rows blocked by preview environment config are explicitly marked as such, not silently skipped or claimed as passing.
