# Decisions log

**D-001 · Baseline document.** The brief referenced an attached `ROOM307_Master_Implementation_Prompt.md`.
That file was not present in the session or the repository. I used the brief itself (sections 1–8) as the
baseline and defined milestones M0–M5 in IMPLEMENTATION_PLAN.md. If the master spec exists, it should be
reconciled against this plan.

**D-002 · Location in repository.** The only repository in scope (`qarar-ai-v10`) holds an unrelated
product. ROOM 307 lives in a self-contained `room307/` directory with its own package.json, so it can be
moved to its own repository unchanged (`git subtree split -P room307`).

**D-003 · Deterministic truth, AI as renderer.** LLMs never receive the case truth; they voice lines the
engine selected. Reasons: (1) fairness — a mystery must be solvable and consistent, and LLMs drift and
invent; (2) spoiler/prompt-injection resistance by construction — a model cannot leak what it never
saw; (3) the game works offline and in demo mode; (4) cost — calls are small and capped. Trade-off: the
conversational range is bounded by authored content (519 lines for Case 001) plus LLM rephrasing,
rather than unbounded improvisation. LLM topic refinement widens what free text is understood.

**D-004 · SQLite via `node:sqlite`.** Zero native dependencies, single-file persistence, WAL, enough for
a single-node deployment of thousands of concurrent players. Games are versioned JSON documents
(optimistic concurrency). Postgres path: the `db.ts` module is the only persistence boundary (~10
functions); swap to `pg` with the same schema (JSONB for state) for multi-instance deployments.
Serverless platforms with ephemeral disks (e.g. Vercel) are not suitable without that swap.
Loaded with `process.getBuiltinModule("node:sqlite")` because Turbopack rewrote `createRequire` calls
and broke the import in the production bundle (found by the E2E web-server health check).

**D-005 · Anonymous sessions.** No accounts in v1: a signed cookie identifies the player, so the first
experience has zero friction. Accounts (email magic link / OAuth) are a roadmap item needed for
cross-device saves and purchases.

**D-006 · Default model.** Anthropic default is `claude-opus-5-5` at low effort with a cached system
prompt; operators can pick a cheaper model (`AI_MODEL=claude-haiku-5-5`) — see cost estimates in README.
OpenAI/Gemini/OpenAI-compatible providers use plain REST so no extra SDKs are needed.

**D-007 · Procedural art instead of photo portraits.** No image-generation or stock source is available
in this environment, and shipping uncredited photorealistic faces is a licensing risk. Portraits are
procedural SVG noir illustrations (animated by mood). The `PortraitSpec` interface is designed so
commissioned or generated portrait art can replace them per character.

**D-008 · Synthesised audio.** Ambience and SFX are generated with WebAudio at runtime — no asset
licensing, ~0 KB download. Sound is off until the player enables it (browser autoplay rules).

**D-009 · Case generation.** Shipped the *validator* (the hard part: consistency + solvability proof)
rather than an unvalidated LLM case generator. Any generated case must pass `validateCase()` before it
can be registered. The drafting generator is on the roadmap.

**D-010 · Testing without provider network access.** The sandbox cannot reach provider APIs. Provider
behaviour is verified with injected mock providers (unit tests) covering success, spoiler leakage,
invented facts, refusals, timeouts, failures/circuit breaker and token budget. Real-provider calls are
not verified in this environment and are listed as a known limitation.
