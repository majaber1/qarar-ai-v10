# ROOM 307 — notes for AI coding agents

Noir AI detective game. Next.js 16 (App Router, React 19), TypeScript strict, SQLite (`node:sqlite`).
Everything lives in this `room307/` directory.

## Commands
- `npm run dev` — dev server on :3307
- `npm run build && npm start` — production (standalone server, :3307)
- `npm run typecheck` · `npm test` (vitest, tests/unit) · `npm run validate:case`
- `npm run test:e2e` — Playwright (builds must exist; starts its own server on :3317 with a throwaway DB)

## Rules that must not be broken
1. **Never send case truth to an LLM.** `src/ai/*` may only use the `Directive` (convey line, mood,
   stance, persona). Do not add solution, secrets, timeline or other characters' data to prompts.
2. **Never expose truth in `toView()`** while `status === "active"`. Tests assert this.
3. **Every case change must pass `npm run validate:case`** (consistency + solvability fix-point).
4. Every player-visible string is bilingual `{ en, ar }`; Arabic must be real Arabic (validator checks).
5. Use CSS logical properties (`margin-inline-start`, `inset-inline-end`) — the UI is RTL in Arabic.
6. API input is untrusted: validate in `parseAction`, keep the same-origin check and rate limits.
7. Don't load `node:sqlite` with `require`/`import` — Turbopack breaks it. Use `process.getBuiltinModule`.

## Map
- `src/engine` — types, game rules, emotion, intent classifier, evaluation, view projection, validator
- `src/cases/case001` — world (topics, evidence, locations, claims, contradictions, timeline, solution) and characters (dialogue)
- `src/ai` — providers, renderer, guard
- `src/server` — db, http helpers, service (action orchestration)
- `src/app` — pages and API routes · `src/ui` — client components, i18n, audio, portraits, scene art
- `docs/CASE001_BIBLE.md` — **spoilers**: full truth of Case 001
