# Qarar AI V10 — Architecture

Last verified against current `main`: **2026-08-26**.

## Source-of-truth policy

1. **Code truth:** current GitHub `main`.
2. **Runtime truth:** public `GET /api/deployment-health` on the Next.js application plus FastAPI `/api/health` and `/api/readyz` behind the server-side backend binding.
3. **Architecture truth:** this document.
4. **Historical QA/release reports:** evidence for the date/version recorded in each report; they do not override current runtime health.
5. **Portfolio truth:** Jaber Dashboard must synchronize from `.jaber-dashboard.json`, GitHub HEAD and live health instead of copying operational claims manually.

## System overview

```text
Browser
  |
  v
Next.js 16 App Router / BFF
  |  server-side QARAR_BACKEND_URL
  |  public /api/deployment-health
  v
FastAPI V10
  |-- /api/cases
  |-- /api/platform
  |-- /api/knowledge
  |-- /api/fabric
  |-- /api/connect
  |-- /api/workspace
  |-- /api/health
  `-- /api/readyz
        |
        +--> PostgreSQL + pgvector
        +--> Object storage: local OR S3-compatible
        +--> Optional AI provider
        +--> MCP / automation boundaries
```

The public product URL is `https://qarar-ai-v10.vercel.app`. Browser clients do not need direct backend credentials; the Next.js layer uses the server-only `QARAR_BACKEND_URL`/`BACKEND_URL` binding.

## Health contract

### Frontend/BFF

`GET https://qarar-ai-v10.vercel.app/api/deployment-health`

The endpoint checks the configured FastAPI backend through **`/api/readyz`** and, when reachable, fetches `/api/health` to expose only a safe allow-list of backend readiness fields.

Safe fields include:

- frontend/backend readiness
- backend version
- database type
- AI enabled/provider state
- object-storage state/provider
- auth mode

No connection strings, access keys or tokens are returned.

### FastAPI

- `GET /api/health` — process/configuration summary including database and object-storage mode.
- `GET /api/readyz` — verifies database reachability with `SELECT 1`; a running process with a failed database is not considered ready.

## Presentation tier

- Next.js **16** App Router
- Bilingual Arabic/English experience with RTL/LTR support
- Server-side BFF/reverse-proxy pattern for backend access
- Executive, PM and technical/developer workflows are views of one product, not separate products

## Application tier

FastAPI V10 provides tenant-scoped APIs for:

1. decision cases and deterministic analysis
2. platform/audit/cost-governance services
3. knowledge ingestion and retrieval
4. Knowledge Fabric / evidence provenance
5. MCP/connect integrations and automation callbacks
6. workspace/project/user operations

Cross-cutting controls include authentication, tenant isolation, request IDs, structured logging, rate limits, CORS restrictions, malware-scan state and approval enforcement.

## Decision lifecycle

1. Case creation
2. Context, options and criteria definition
3. Evidence ingestion and trust classification
4. Deterministic scoring + mandatory gates
5. Scenario/sensitivity analysis
6. Optional AI synthesis grounded in structured results/evidence
7. Human review and justified override when authorized
8. Approval and immutable audit evidence
9. Optional execution/automation callback
10. Outcome tracking

## Data tier

### PostgreSQL + pgvector

Relational system of record for decisions, evidence metadata, audit events, workspaces, usage/cost governance and integration records. Vector data supports evidence retrieval.

Production readiness is determined by `/api/readyz`, not by the mere presence of `DATABASE_URL`.

### Object storage

The backend implements two providers in `backend/app/services/object_storage.py`:

- `local` — filesystem storage, suitable for local development but ephemeral on serverless production.
- `s3` / `minio` — S3-compatible durable storage through `boto3`.

S3-compatible configuration uses:

- `OBJECT_STORAGE_PROVIDER=s3` (or the mapped Pydantic field)
- `S3_ENDPOINT_URL`
- `S3_BUCKET`
- `S3_ACCESS_KEY`
- `S3_SECRET_KEY`
- `S3_REGION`

Cloudflare R2 is compatible with this S3 path. The health endpoint reports `object_storage` and `storage_provider`; use those runtime values instead of assuming R2 is configured because the code supports it.

## AI boundary

The deterministic decision engine is authoritative. Optional AI synthesis is controlled by `AI_ENABLED`, provider/model configuration and server-side credentials. Model output must not replace mandatory gates, numeric provenance or human approval.

## Tenant isolation and security

- Auth identity/tenant is derived from the authenticated principal, not trusted from arbitrary client payloads.
- Non-development startup refuses unsafe authentication/CORS configuration.
- Signed automation callbacks use timestamp, nonce and HMAC verification.
- Rate limiting is enforced per user/tenant; the current in-process limiter should move to shared infrastructure before multi-process scale.
- Secrets remain environment variables and must never be committed or returned by health endpoints.

## Documentation maintenance rule

Any change to the frontend/backend boundary, database, object-storage provider, health paths, authentication model or major service topology must update this file in the same PR. Jaber Dashboard should flag README/Architecture as stale when their Git blob SHA or verification timestamp falls behind relevant runtime/code changes.
