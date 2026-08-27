# قرار | Qarar — Decision Intelligence Platform

**Version 10.0.0-beta.1 — قرارات أوضح. بثقة أكبر. / Decide Better.**

Evidence → Decision Provenance → Mandatory Gates → Business Scenarios → Human Review → Audited Action.

## Operational source of truth

Last verified against current repository and public deployment: **2026-08-26**.

| Layer | Canonical source | Current state |
| --- | --- | --- |
| Code | `main` in `majaber1/qarar-ai-v10` | V10 Next.js + FastAPI code present |
| Public app | `https://qarar-ai-v10.vercel.app` | Frontend reachable |
| Deployment health | `GET /api/deployment-health` | Canonical frontend↔backend runtime check |
| Backend health | FastAPI `GET /api/health` | Safe configuration summary |
| Backend readiness | FastAPI `GET /api/readyz` | Database connectivity check |
| Database | PostgreSQL + pgvector target | Runtime readiness must come from `/api/readyz` |
| Object storage | local or S3-compatible (`boto3`) | Cloudflare R2 is supported through the S3-compatible path; runtime health determines whether durable storage is actually configured |
| Architecture | `docs/ARCHITECTURE.md` | Canonical V10 architecture |

**Runtime health overrides prose and old QA reports.** At the start of this 2026-08-26 audit the public deployment-health endpoint returned `frontend=ready` and `backend=unreachable`. A contract bug was found: the frontend probe called `/readyz` while FastAPI exposes `/api/readyz`. The source-of-truth update corrects that path and adds safe backend storage state to health. The production state must be re-read after this change is deployed; do not infer backend/storage readiness from this README alone.

Machine-readable portfolio metadata is stored in `.jaber-dashboard.json` so Jaber Dashboard can synchronize GitHub and runtime facts rather than copying them manually.

## Public application

- **Production URL:** `https://qarar-ai-v10.vercel.app`
- **Architecture:** single public product URL; Next.js server-side BFF binds to the FastAPI backend through server-only `QARAR_BACKEND_URL` or `BACKEND_URL`.

## What V10 delivers

| Area | V10 behavior |
|---|---|
| Evidence → Score Provenance | Every score is traceable to evidence citations, trust ratings, confidence factors and deterministic calculation steps |
| Mandatory Gates | Disqualifying thresholds can eliminate non-compliant options while retaining numeric scores for auditability |
| Business Scenarios | Automated scenario presets and sensitivity comparison |
| Human Review & Overrides | Authorized overrides require justification and trigger deterministic recalculation/staleness handling |
| Decision Templates | Reusable decision templates for common enterprise scenarios |
| Visual Criteria Builder | Custom weights, directions, scales and gate thresholds |
| Deterministic Authority | Python scoring remains authoritative over optional AI synthesis |
| Enterprise Foundation | Tenant isolation, bilingual RTL/LTR, Next.js 16, FastAPI, PostgreSQL/Alembic, pgvector and automated test coverage |

## Explainable calculation model

Each criterion is stored with a weight, scale, direction (`higher_better` or `lower_better`) and explicit missing-value policy. Raw scores are bounded and normalized to 0–100.

`normalized = (bounded_raw - scale_min) / (scale_max - scale_min) × 100`

For `lower_better`, Qarar uses `100 - normalized`. The option score is:

`weighted_score = Σ(normalized_i × weight_i) / Σ(included_weight_i)`

An `incomplete` missing criterion invalidates the score; `exclude` removes its weight from the denominator. Ties and sensitivity are explicit rather than hidden in AI prose.

Confidence is deterministic and excludes uncalibrated model self-confidence. The API/UI retain contributing factors, uncertainties and concrete improvement actions.

## Runtime health

Public BFF endpoint:

```text
GET https://qarar-ai-v10.vercel.app/api/deployment-health
```

FastAPI endpoints behind the server-side backend binding:

```text
GET /api/health
GET /api/readyz
```

`/api/deployment-health` checks `/api/readyz` and returns a safe allow-list from backend health when available, including database, AI and object-storage state. It does not expose credentials or connection strings.

## Object storage

`backend/app/services/object_storage.py` implements:

- `local` filesystem storage — local-development friendly but ephemeral on serverless production.
- `s3` / `minio` S3-compatible storage — suitable for durable production object storage.

Cloudflare R2 can be used through the S3-compatible path. Configuration is driven by the backend settings corresponding to:

```text
OBJECT_STORAGE_PROVIDER
S3_ENDPOINT_URL
S3_BUCKET
S3_ACCESS_KEY
S3_SECRET_KEY
S3_REGION
```

Code support is **not** proof of production configuration. Use health after deployment.

## Secure quick start

1. Copy `backend/.env.example` to `backend/.env` for local development and replace sample secrets.
2. For containers, set strong database/object-storage/API secrets in the environment.
3. Apply migrations before starting production services.

```bash
cd backend
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --port 8000

cd ../frontend
npm ci
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm run start
```

For Docker:

```bash
docker compose config
docker compose build
docker compose up -d
```

## Signed n8n callbacks

Configure the same high-entropy `AUTOMATION_CALLBACK_SECRET` in Qarar and the trusted workflow runtime. Callbacks use timestamp, nonce and HMAC-SHA256 verification. Allowed statuses are `executed`, `failed`, and `cancelled`; stale signatures and reused nonces are rejected.

## Verification

```bash
cd backend
python -m pytest -q
python -m compileall -q app tests
python -m alembic upgrade head
python -m alembic check

cd ../frontend
npm ci
npm run typecheck
npm run build
npm run test:e2e
npm audit --omit=dev --audit-level=high
```

The latest Production QA status is the [2026-08-27 post-Criteria/Option-Intelligence release-gate report](docs/qa/QARAR_FINAL_RELEASE_GATE_2026-08-27.md). Its current verdict is **FAIL / NO-GO** because the two public Production aliases were verified on stale deployment SHAs; the post-feature functional journey remains explicitly `NOT EXECUTED` until both aliases serve the intended release. The 2026-08-22 report and other material in `docs/` remain historical evidence only. Runtime health and immutable deployment metadata remain authoritative over prose.

## Arabic, English, and RTL

The language switcher persists the user's preference and applies `lang` plus `dir`. Shared status and urgency labels are localized centrally. URLs, IDs, model names, code and financial values remain readable as LTR islands where appropriate.

Proprietary — Qarar AI Enterprise Platform.
