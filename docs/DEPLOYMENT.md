# Qarar AI V8 — Deployment Guide

## Production topology

The Vercel project hosts the Next.js frontend only. A complete production deployment also requires a separately hosted FastAPI service, PostgreSQL/pgvector, and S3-compatible durable object storage.

Before promoting the frontend, configure the server-only `QARAR_BACKEND_URL` in Vercel for Production and Preview. It must include the backend `/api` suffix. The value is never exposed to the browser.

Use `GET /api/deployment-health` on the frontend as the deployment probe. It returns `503` with `backend: not_configured`, `unreachable`, or `not_ready` until the backend and database are healthy.

## Docker Compose (recommended)

```bash
# Core stack: PostgreSQL + API + MCP + Frontend
docker compose up -d

# With automation (n8n)
docker compose --profile automation up -d

# With malware scanning (ClamAV)
docker compose --profile security up -d

# Full stack
docker compose --profile automation --profile security --profile platform up -d
```

## Vercel FastAPI service

The `backend` directory is independently deployable as a Vercel Python project. Keep it as a separate project from the linked `frontend` project so the existing Next.js build and domain are not replaced.

Required production variables are `ENVIRONMENT=production`, a pooled PostgreSQL `DATABASE_URL`, a non-development `QARAR_API_KEYS_JSON` or production OIDC configuration, and the canonical frontend origin in `CORS_ORIGINS`. Run `python -m alembic upgrade head` against the production database before directing frontend traffic to the service.

After the backend deployment is ready, set the frontend project’s server-only `QARAR_BACKEND_URL` to `https://<backend-domain>/api` for Production and Preview, then redeploy the frontend. Never use SQLite or local object storage for production writes on Vercel because function filesystems are ephemeral.

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | `sqlite:///./qarar.db` | PostgreSQL or SQLite connection string |
| `QARAR_API_KEYS_JSON` | Yes | `{}` | JSON mapping API keys to tenant/roles |
| `AUTH_REQUIRED` | No | `true` | Require authentication on all endpoints |
| `AI_API_KEY` | No | | OpenAI/Anthropic API key for real AI |
| `AI_PROVIDER` | No | `mock` | Currently `openai` or `mock` |
| `OIDC_ENABLED` | No | `false` | Enable OIDC JWT validation |
| `OIDC_ISSUER` | No | | OIDC issuer URL |
| `OIDC_JWKS_URL` | No | | JWKS endpoint URL |
| `OIDC_AUDIENCE` | No | | Expected JWT audience |
| `MALWARE_SCAN_ENABLED` | No | `false` | Enable ClamAV scanning |
| `CLAMAV_HOST` | No | `localhost` | ClamAV daemon host |
| `CLAMAV_PORT` | No | `3310` | ClamAV daemon port |
| `MCP_API_KEY` | No | | Key for MCP service connections |
| `AUTOMATION_ENABLED` | No | `false` | Enable n8n automation |
| `N8N_BASE_URL` | No | `http://localhost:5678` | n8n instance URL |
| `RATE_LIMIT_ENABLED` | No | `true` | Enable rate limiting |

### Frontend

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `QARAR_BACKEND_URL` | Yes | `http://localhost:8000/api` | Backend API URL |
| `QARAR_DEV_AUTO_LOGIN_KEY` | No | | API key for dev auto-login |

## Database Setup

### PostgreSQL (production)

```bash
# Create database with pgvector extension
psql -c "CREATE DATABASE qarar;"
psql -d qarar -c "CREATE EXTENSION vector;"

# Run migrations
cd backend
DATABASE_URL=postgresql+psycopg://user:pass@host:5432/qarar python -m alembic upgrade head
```

### SQLite (development)

No setup needed — tables auto-created on first run.

## Seed Demo Data

```bash
cd backend
python scripts/seed_demo.py  # Creates 4 sample cases with evidence
```

## Health Checks

- `GET /api/health` — authenticated, full system status
- `GET /api/readyz` — unauthenticated, database reachability probe
- Frontend `GET /api/deployment-health` — verifies Vercel configuration and backend readiness

## Required release gates

The repository CI enforces backend tests and compilation, Alembic upgrade/check, frontend typecheck/build/audit, and Compose configuration validation. Production infrastructure still requires operator-supplied credentials; never commit them to the repository.

## Pre-traffic migration checklist (mandatory before directing production traffic to a new backend deployment)

A real production incident (Phase 1B, 2026-08-29) traced an ongoing `HTTP 500` on `GET /api/projects/{id}` to `decision_cases.options` being missing from the production database, even though the migration that adds it had reportedly been run once before. Migrations are never run automatically on deploy — they must be manually re-verified every time, or drift silently returns. Complete every step below before cutting traffic to a new backend deployment:

1. [ ] `DATABASE_URL=<production-url> python -m alembic current` — record the database's current revision(s).
2. [ ] `python -m alembic heads` — record the repository's head revision(s) (run without `DATABASE_URL` override; this reads the migration scripts, not a database).
3. [ ] If step 1's output does not exactly match step 2's, run `DATABASE_URL=<production-url> python -m alembic upgrade head` and re-run step 1 to confirm it now matches.
4. [ ] `DATABASE_URL=<production-url> python backend/scripts/predeploy_check.py` — must print `PREDEPLOY CHECK PASSED` and exit 0. This automates steps 1-3 into a single fail-loud check; run it as the final gate immediately before cutover.
5. [ ] Record the date, the revision confirmed, and who ran the check in the deployment's release notes/QA doc — the 2026-08-22 QA doc claimed this was already done once and it silently drifted back, so a dated record matters more than a one-time claim.

Do not skip this checklist because "it was already done" — that exact assumption is what caused the incident this checklist exists to prevent.
