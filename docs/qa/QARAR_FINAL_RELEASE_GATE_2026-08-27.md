# Qarar V10 — Post-Criteria/Option-Intelligence Production QA Report

**Verification date:** 2026-08-28 (Asia/Riyadh)  
**Public frontend:** `https://qarar-ai-v10.vercel.app`  
**Public backend:** `https://qarar-ai-backend.vercel.app`

## Release verdict

**CONDITIONAL GO for the deployed synthetic Production journey; repository release remains blocked until GitHub accepts the two local blocker commits and the named GCC tenant regression is executed with an authenticated session.**

The stale-deployment blocker is resolved. The backend public alias serves the recovered FastAPI application and the frontend serves the intended, byte-identical frontend subtree. A complete new Synthetic QA enterprise passed the decision loop, security, scoring, Knowledge, and durability checks. Two constraints remain: GitHub rejects pushes with `403 account suspended`, so final backend source is deployed but absent from remote `main`; and no authenticated GCC Logistics tenant session was available, so that named-tenant mutation was not fabricated.

Migration `508b9e50613d` was not rerun.

## 1. Source and deployment identity

| Item | Verified value |
|---|---|
| GitHub `main` HEAD | `44bc9ab6acab209351cbb8d63f10c941596d709a` |
| Local tested/deployed backend revision | `767c274` (parent includes `19b3111`) |
| Frontend Production deployment | `dpl_4ef8nwdob9DcCjAW4P5kUXFLQbLQ` |
| Frontend immutable URL | `https://qarar-ai-v10-e57notxwn-20262031.vercel.app` |
| Frontend public alias | `https://qarar-ai-v10.vercel.app` |
| Backend Production deployment | `dpl_C5YHeStSBBu1yf2CSbFFvrrYNA3L` |
| Backend immutable URL | `https://qarar-ai-backend-opbnp7s41-20262031.vercel.app` |
| Backend public alias | `https://qarar-ai-backend.vercel.app` |

Vercel metadata links both projects to `majaber1/qarar-ai-v10`. The frontend uses Next.js. The backend uses Python, retains Root Directory `backend`, and was uploaded with the `backend/` prefix. Its live entrypoint is `backend/api/index.py`; obsolete `backend/index.py` is absent.

Source-uploaded Production deployments do not carry a Git SHA in Vercel metadata. Their identity is recorded as the exact local commit used to create the deployment tree, not invented as a Vercel Git SHA. The frontend subtree is byte-identical from `d6b52a1` through the later backend-only commits.

## 2. Production smoke and runtime

| Check | Result |
|---|---|
| Backend `/` | PASS — FastAPI JSON, not source text |
| Backend `/health` | PASS |
| Backend `/api/health` | PASS — PostgreSQL, OpenAI, Knowledge, S3-compatible storage configured |
| Backend `/api/readyz` | PASS — ready |
| OpenAPI routes | PASS — Criteria compile/customize/accept, Option detect, Evidence Plan, provenance |
| Frontend `/` and `/login` | PASS — public 200 responses |
| Frontend feature source | PASS — Workspace, Criteria, Options, Evidence Plan, Knowledge, trust-history components in served release subtree |
| Final runtime errors | PASS — no Vercel runtime-error group during successful analysis |

The in-app browser connection was unavailable, so visual-only assertions are not claimed. UI activation was established through public HTTP, deployment/source identity, and successful live API journeys used by those panels.

## 3. Confirmed blockers fixed

1. Added missing `/health` compatibility route.
2. Fixed Option Intelligence extracting evidence headings instead of explicitly labelled alternatives.
3. Preserved filename dots in Knowledge citations.
4. Bounded OpenAI calls to the serverless ceiling and disabled SDK-level retries.
5. Fixed AI Option generation using the legacy six scoring keys instead of the accepted context framework. Fifteen targeted tests passed, followed by a successful Production retest.

## 4. GCC Logistics regression

| Required check | Result |
|---|---|
| Evidence 07 `C -> B` | NOT EXECUTED — no authenticated GCC tenant session |
| Evidence 08 `D -> B` | NOT EXECUTED — no authenticated GCC tenant session |
| GCC audit history | NOT EXECUTED |
| Exact GCC Arabic query | NOT EXECUTED in the named tenant |

No GCC record was guessed and no mutation was applied to an unidentified tenant. The exact Arabic query was executed successfully in the new Synthetic QA enterprise.

## 5. New Synthetic QA enterprise

One clearly labelled synthetic enterprise was created with project `15`, case `11`, three role-specific users, and a separate isolation tenant.

| Journey stage | Result |
|---|---|
| Signup / login / roles | PASS |
| Project / Workspace | PASS |
| Case / classification | PASS — `vendor_procurement_selection` |
| Criteria Intelligence | PASS — seven context-derived keys, not the old global six |
| Accept / customize / version | PASS |
| Option Intelligence | PASS — Synthetic Path Alpha/Beta/Gamma, exact evidence filenames, no fabricated vendor |
| Evidence Plan | PASS — seven gaps before upload |
| Batch upload | PASS — three synthetic files |
| Trust edit / audit | PASS — Alpha `C -> B`, actor, reason, timestamp |
| Knowledge Arabic | PASS — 11.6 s; no infinite API wait; all exact `.txt` filenames |
| Knowledge English | PASS — 7.536 s; all exact `.txt` filenames |
| Real AI | PASS — final run used eight OpenAI agents plus Python scoring; no mock |
| Independent scoring | PASS — A `68.00`, B `64.20`, C `57.55`, exact matches |
| Provenance | PASS |
| Gates | PASS — live PASS, FAIL, and mandatory-unproven INDETERMINATE observed |
| Missing evidence | PASS — remained null/invalid, never zero |
| Sensitivity / recommendation | PASS |
| Human approval | PASS — executive approved A |
| Action / Outcome | PASS |
| Reload / fresh login | PASS |

The first AI pass returned `needs_clarification` instead of inventing evidence. After explicit synthetic-only clarification, the pre-fix run exposed an operations timeout with recorded fallback reason. The final post-fix run used OpenAI for every AI agent and Python for scoring, with no mock source.

## 6. Security and durability

| Check | Result |
|---|---|
| RBAC | PASS — PM approval `403`; analyst override `403` |
| Tenant isolation | PASS — cross-tenant project, case, object each `404`; isolated list empty |
| R2/S3 durability | PASS — fresh-login downloads matched upload SHA-256 |

Hashes: source 20 `3b2c43e911227bb92ed1e518cc44d7c7c5331e275de9b3392152738fb4e027c6`; source 21 `97f4cb96b287aa0f5575f18bf6df828ccaa320f5438b632244aff1f0a863da1c`; source 22 `5569d9a86f08051204070868609afed7c3a5a22bae9d546e6afd703ac419cc01`.

## 7. Repository publication blocker

Commits `19b3111` and `767c274` were created locally and deployed. Every push failed with `remote: Your account is suspended` / HTTP 403. Remote `main` remains `44bc9ab6acab209351cbb8d63f10c941596d709a`. GitHub write access must be restored and local commits pushed before an unconditional GO.

## Final statuses

- REAL AI: PASS
- CRITERIA INTELLIGENCE: READY
- OPTION INTELLIGENCE: READY
- EVIDENCE PLAN: READY
- KNOWLEDGE FABRIC: READY
- EVIDENCE FLOW: READY
- RBAC: PASS
- TENANT ISOLATION: PASS
- FULL DECISION LOOP: PASS
- PRODUCTION: CONDITIONAL GO
