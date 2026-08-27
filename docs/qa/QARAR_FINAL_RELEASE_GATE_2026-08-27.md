# Qarar V10 — Post-Criteria/Option-Intelligence Production QA Report

**Date:** 2026-08-27

**Release source of truth:** `main` at `d6b52a19b98de714d499dddb144b7aabb646ca7c`

**Production frontend:** `https://qarar-ai-v10.vercel.app`

**Production backend:** `https://qarar-ai-backend.vercel.app`

**Verdict:** **FAIL / NO-GO — PUBLIC PRODUCTION ALIASES ARE STALE**

## Scope and constraints

This is the canonical post-Criteria/Option-Intelligence Production QA report for the 2026-08-27 final release gate. It supersedes the 2026-08-22 report as the latest QA status, but does not rewrite or invalidate that earlier historical evidence.

- Release verification must run against the two public Production aliases above.
- Database migration `508b9e50613d` was already applied and verified before this run. It was not rerun, and no database credential was requested.
- The stale `backend/index.py` entrypoint defect was fixed in commit `f465f7722437c1c2fe62bd2602c59b6645aa2d67`.
- No redesign or new feature work is in scope.
- GCC Logistics evidence changes must be limited to evidence 07 `C -> B` and evidence 08 `D -> B`, with audit history verified.
- The fresh enterprise journey must use clearly labelled synthetic data. No real vendor identity and no fabricated vendor presented as a real company may be used.
- AI acceptance requires observable `REAL_OPENAI` provenance, or an explicitly expected deterministic engine. An unexplained or silent mock fallback is a failure.
- Displayed scoring must match an independent calculation from persisted criteria, weights, option ratings, gate states, and missing-evidence treatment.
- RBAC and tenant isolation require both positive and negative authorization probes.
- R2 durability requires checksum-identical retrieval after reload and a fresh login. Cross-tenant object access must fail.

## 1. Deployment identity

Deployment identity was read from Vercel deployment metadata for the exact public hostnames. It was not inferred from repository state or from the newest deployment in each project.

| Surface | Public Production deployment | SHA served by public alias | Intended deployment | Intended SHA | Result |
|---|---|---|---|---|---|
| Frontend | `dpl_H6gZmyem37ae979pRR5FX96pvRET` | `e22933ef7efe9900c350e0cf944b106848bbabbe` | `dpl_AmZ8qTvkEZDpTP4VhsfbWTBvXjdd` | `d6b52a19b98de714d499dddb144b7aabb646ca7c` | **FAIL** |
| Backend | `dpl_97hJ1fctWXUwdw1JkndK3dvKLaJH` | `d3a8d3533380f5d9635692124f8db52043a21ace` | `dpl_4vPBtTpshe8atdE4b3s28ZtHAgX4` | `d6b52a19b98de714d499dddb144b7aabb646ca7c` | **FAIL** |

Both intended deployments were `READY` and attached to their Git-main aliases, but neither public Production alias served them at verification time.

## 2. Production smoke results

| Check | Observed result | Verdict |
|---|---|---|
| Frontend `/` | `200 OK`, Qarar landing page rendered | PASS |
| Frontend `/login` | `200 OK`, login form rendered | PASS |
| Backend `/api/health` | `200 OK`; version `10.0.0-beta.1`, AI enabled, OpenAI provider, PostgreSQL, knowledge ready, auth required | PASS |
| Backend `/health` | `404 Not Found` | FAIL |
| Backend `/` | `200 OK`, but returned raw stale `backend/index.py` source as `application/octet-stream` | **FAIL** |

The backend root response is direct runtime proof that the public backend predates the `f465f772...` entrypoint fix. A healthy `/api/health` response does not override that release-identity failure.

## 3. Runtime errors

Vercel runtime-error inspection for the preceding 24 hours returned:

- Frontend: two `/api/deployment-health` failures with `backend unreachable` and an abort caused by timeout. The last affected deployment was `dpl_H6gZmyem37ae979pRR5FX96pvRET`.
- Backend: no runtime error group reported in the selected interval.

## 4. Functional release checks

The release identity check is a prerequisite for functional certification. Mutating tests were not run against the obsolete public deployments because successful results would certify the wrong code and would not prove this release.

| Required check | Status | Reason |
|---|---|---|
| GCC evidence 07 `C -> B` | NOT EXECUTED | Public Production does not serve release SHA |
| GCC evidence 08 `D -> B` | NOT EXECUTED | Public Production does not serve release SHA |
| GCC trust audit history | NOT EXECUTED | Dependent mutation intentionally not made |
| Exact previously stalled Arabic Knowledge query | NOT EXECUTED | Latest spinner/citation fix is not on the public frontend/backend pair |
| New Synthetic QA enterprise, complete journey | NOT EXECUTED | Would exercise obsolete deployments |
| Context-derived criteria, not old global six | NOT EXECUTED | Latest feature deployment is not public Production |
| Evidence-backed Option Intelligence | NOT EXECUTED | Latest feature deployment is not public Production |
| Missing evidence not scored as zero | NOT EXECUTED | Latest feature deployment is not public Production |
| Mandatory unproven gate = `INDETERMINATE` | NOT EXECUTED | Latest feature deployment is not public Production |
| Real AI with no unexplained mock fallback | NOT EXECUTED | Full analysis journey not started |
| Independent scoring reconciliation | NOT EXECUTED | No new scored case exists for this release |
| RBAC positive/negative matrix | NOT EXECUTED | No new release tenant/users were created |
| Cross-tenant isolation probes | NOT EXECUTED | No new release tenant/users were created |
| R2 durability and checksum verification | NOT EXECUTED | No new release evidence was uploaded |
| Reload/fresh-login persistence | NOT EXECUTED | Complete journey did not begin |

No unexecuted item is reported as PASS.

## 5. Blocker remediation attempt

The source fix already exists on `main`; no additional code change was justified for the alias defect. A CLI alias-promotion attempt was made from the verification environment, but that environment had no Vercel CLI credential. The connected Vercel integration supported deployment inspection and runtime logs but exposed no alias-promotion operation. No authenticated browser session was available for dashboard promotion.

Required deployment action:

1. Promote frontend deployment `dpl_AmZ8qTvkEZDpTP4VhsfbWTBvXjdd` to the public frontend Production alias.
2. Promote backend deployment `dpl_4vPBtTpshe8atdE4b3s28ZtHAgX4` to the public backend Production alias.
3. Re-read deployment metadata for both public hostnames and require the exact SHA `d6b52a19b98de714d499dddb144b7aabb646ca7c` before running any mutating QA.
4. Rerun the entire release gate and append results to a new report or a clearly dated follow-up report. Do not convert this report's NOT EXECUTED entries to PASS without live Production evidence.

## Final verdict

**FAIL / NO-GO.** The public Production deployments do not contain the intended release. The full functional, security, AI, scoring, and durability gate remains pending until both public aliases serve `d6b52a19b98de714d499dddb144b7aabb646ca7c`.
