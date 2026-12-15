# ROOM 307 — الغرفة 307

A noir, AI-voiced detective and interrogation game in **English and Arabic**.
A property developer is found dead in Room 307 of the Saffron Grand. Search the scenes, send evidence
to the lab, interrogate five suspects and three witnesses, catch their lies, pin the board, and make an
accusation you can prove.

> Spoilers for Case 001 are in `docs/CASE001_BIBLE.md`. Don't open it if you want to play.

## Quick start

```bash
cd room307
npm ci
npm run validate:case     # consistency + solvability proof for every case
npm run build
npm start                 # http://localhost:3307
```

Development: `npm run dev`. Node **22.5+** is required (built-in `node:sqlite`).

### Docker (recommended for production)

```bash
docker build -t room307 room307
docker run -p 3307:3307 -v room307-data:/data --env-file room307/.env.local room307
```

The image validates the case at build time, runs as a non-root user, keeps the database on the `/data`
volume and has a health check (`/api/health`).

## AI configuration

The game is **fully playable with no API key** (`AI_PROVIDER=demo`): characters speak their authored
lines. With a provider configured, an LLM voices each line naturally in the player's language, reacting
to what was said — but it never sees the solution and cannot change facts (see ARCHITECTURE.md §1, §5).

| `AI_PROVIDER` | Needs | Default model |
|---|---|---|
| `demo` | nothing | — |
| `anthropic` | `ANTHROPIC_API_KEY` | `claude-opus-5-5` |
| `openai` | `OPENAI_API_KEY` | `gpt-5-mini` |
| `gemini` | `GEMINI_API_KEY` | `gemini-2.5-flash` |
| `openai_compatible` | `AI_BASE_URL` (Ollama, LM Studio, vLLM, llama.cpp) | `llama3.1` |

Cost/latency controls: `AI_GAME_TOKEN_BUDGET` (per investigation), `AI_TIMEOUT_MS`,
`AI_MAX_OUTPUT_TOKENS`. Every call is logged in the `ai_usage` table with tokens and cost. See `.env.example`.

## Production deployment

1. **Single node (Docker / VM / Fly.io / Railway / Render)** with a persistent volume for `/data`.
   Put it behind HTTPS (the session cookie becomes `Secure` automatically over HTTPS).
2. Set `SESSION_SECRET` (≥ 32 chars) so sessions survive volume resets, and the AI variables.
3. Back up `/data/room307.db` (SQLite online backup, or a volume snapshot).
4. Rate limits are in-memory per instance. For several instances, move persistence to Postgres
   (DECISIONS D-004) and rate limiting to Redis or the edge.
5. Serverless hosts with ephemeral disks (e.g. Vercel) are **not** supported without the Postgres swap.

## Estimated operating costs

Measured design figures: a rendered turn sends ~1.0–1.5k input tokens (actor rules + character card,
cacheable, + mood/memory/last 6 exchanges) and returns ~60–120 output tokens. A typical full
investigation has ~60–120 spoken turns. Estimates below use 100 turns × (1.3k in + 100 out); they are
**estimates, not measured billing** — real provider calls could not be made from the build environment.

| Model | $/MTok in / out | Per investigation (no caching) | With prompt caching (~60% of input cached) |
|---|---|---|---|
| claude-opus-5-5 (default) | 4 / 20 | ≈ $0.72 | ≈ $0.45 |
| claude-sonnet-5-5 | 2 / 10 | ≈ $0.36 | ≈ $0.23 |
| claude-haiku-5-5 | 0.10 / 0.50 | ≈ $0.02 | ≈ $0.01 |
| demo / local model | 0 | $0 | $0 |

Caching applies only if the system prompt reaches the model's minimum cacheable length; otherwise use the "no caching" column.

The per-game token budget (default 150k tokens) caps the worst case at roughly $0.6–0.9 on Opus-class
pricing; beyond it the game continues with authored lines. For a free tier, run Haiku-class or demo mode;
for a premium tier, Opus/Sonnet. Hosting: a single 1 vCPU / 1 GB instance (~$5–15/month) comfortably
serves the game logic; AI cost dominates.

## Project documents

| File | Contents |
|---|---|
| `ARCHITECTURE.md` | System design, AI component mapping, security |
| `DECISIONS.md` | Decision log |
| `IMPLEMENTATION_PLAN.md` | Milestones M0–M5 |
| `PROGRESS.md` | What is done and verified |
| `TEST_REPORT.md` | Real test results |
| `CLAUDE.md` | Rules for AI coding agents |
| `docs/screenshots/` | Screenshots captured from the running game |

## Roadmap

**Voice (next):** per-character TTS voices in EN/AR driven by `lineId` + mood; push-to-talk speech input
(Whisper-class STT) feeding the same classifier; lip-flap on portraits.
**Content:** case-drafting generator (LLM draft → `validateCase()` gate → human edit), case packs,
daily "cold case" mini-mysteries, difficulty settings (hint economy, deadline).
**Presentation:** commissioned portrait art / Live2D avatars using `PortraitSpec`; 3D interrogation room
(Three.js/R3F) reading the same mood/tell events; scored soundtrack.
**Multiplayer:** co-op investigation (shared board, split interrogations) via a server-authoritative
room on the same engine; async "case club" leaderboards per case.
**Commercialisation:** accounts and cross-device saves; free Case 001 + paid case packs or subscription;
AI tier as a premium (operator cost ≈ $0.02–0.70 per investigation depending on model); Arabic-first
market positioning (few premium noir games ship native Arabic); creator tools for licensed cases;
telemetry for funnel/solve-rate balancing.

## Known limitations

See `TEST_REPORT.md` → Known limitations.
