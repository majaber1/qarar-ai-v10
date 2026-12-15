# ROOM 307 — Architecture

## 1. Guiding principle: the truth is code, the voice is AI

ROOM 307 separates **what is true** from **how it is said**.

* The **Case Truth** (who did it, how, when, every alibi, every lie) is authored data, validated at build
  time and deep-frozen at runtime. No model ever sees it.
* A deterministic **engine** decides everything that matters for fairness: what a character says
  (the *line*), whether it is a lie, which secret breaks, which claim is recorded, what evidence is found,
  what time it is, and how the accusation scores.
* An optional **LLM renderer** receives only a per-turn *Directive* (persona, mood, stance, and the
  exact line to convey) and turns it into natural speech in Arabic or English. A guard checks the output
  and falls back to the authored line if the model invents facts, leaks a locked spoiler, breaks the
  fourth wall or answers in the wrong language.

So the game is fully playable — and provably solvable — with **no API key at all** (demo mode), and
adding AI improves the *texture* of conversation without being able to corrupt the mystery.

```
 Browser (Next.js client, React 19)
   │  fetch /api/games/:id/action  (same-origin, signed session cookie)
   ▼
 API routes (src/app/api)  ── rate limit · origin check · body limit · input validation
   ▼
 Game service (src/server/service.ts)          ← "AI Game Director" boundary
   load(state, version) → engine action → [renderLine via provider] → save(version+1) → toView()
   │                │                         │
   │                ▼                         ▼
   │      Engine (src/engine)            AI layer (src/ai)
   │      game.ts · emotion.ts           providers.ts (Anthropic SDK / OpenAI / Gemini / compatible)
   │      intent.ts · evaluation.ts      renderer.ts (budget · timeout · circuit breaker · usage)
   │      view.ts · validator.ts         guard.ts   (spoiler / invented-fact / language checks)
   ▼
 SQLite (node:sqlite, WAL): games (versioned JSON) · messages · ai_usage · players · meta
```

## 2. Mapping of the requested AI components

| Requested component | Implementation |
|---|---|
| AI Game Director | `server/service.ts` + engine `tick()` director events (`d_homicide`, `d_warrant`, `d_press`…) that react to progress and time |
| Case Truth Engine | `cases/case001/*` (authored truth), `engine/registry.ts` (deep-freeze, indexes) |
| Suspect / Witness Agents | `Character` definitions (persona, topics, lies, secrets, reactions, generic lines) driven by `engine/game.ts#interrogate/present`; voiced by `ai/renderer.ts` |
| Evidence Engine | `discover`, `search`, `examine`, hotspots with conditions, evidence `requires` chains |
| Forensic Agent | `requestForensics` / `wait` — timed lab analyses that produce new evidence; Dr. Lina Farouk (expert character) explains results |
| Psychology / Emotion Engine | `engine/emotion.ts` — stress, trust, volatility, composure, pressure response (shut down / crack / defiant), derived mood, visible tells |
| Character Memory Engine | per-character `memory`, spoken-line tracking, repeats, presented evidence, revealed secrets, transcript (DB) fed back to the renderer |
| Contradiction Engine | claims recorded from testimony; `proveContradiction(claim, proof)` against authored contradiction table |
| Evaluation Engine | `engine/evaluation.ts` — culprit, motive, method, proof groups, contradictions, efficiency, hint penalties, rank |
| Case Generation Engine | `engine/validator.ts` (the gate every generated case must pass: references, bilingual completeness, timeline sanity, spoiler leaks, *solvability fix-point*) + `scripts/validate-case.ts`. A generator that drafts new cases is on the roadmap; it plugs in before this validator. |

## 3. Engine

* **State** (`GameState`) is plain JSON: clock, discovered evidence, visited locations, character states,
  claims, contradictions, forensics queue, notes, board, hints, AI usage, result.
* **Clock**: every action costs in-game minutes (question 3, present 5, travel 10, search 12, examine 4,
  lab request 5, challenge 4). Lab results arrive over time. A 48-hour deadline drives efficiency score
  and director events.
* **Interrogation**: `classify()` maps free text (EN/AR) to a topic with keyword scoring after Arabic
  normalisation (diacritics, alef/ya/ta-marbuta variants, Arabic digits); detects tone (aggressive/
  respectful) and prompt-injection/meta attempts. Unclassified text may be refined by the LLM, which can
  only pick from public topic ids. The engine then picks a line by conditions (evidence held, secrets
  revealed, stress/trust thresholds) and priority, preferring unspoken lines.
* **Secrets** unlock by unlock paths (present evidence X, or ask topic Y once conditions hold, e.g.
  stress ≥ 60 and two prior secrets revealed). The culprit's confession requires the full weight of proof.
* **View projection** (`toView`) exposes only discovered information. Stress/trust are banded. The
  solution, truth flags, red-herring flags and proof groups are not present until the case is closed.

## 4. Validation & solvability

`validateCase()` runs in unit tests, in `npm run validate:case`, and in the Docker build. Beyond
referential integrity it runs a **fix-point simulation** of an idealised player (all reachable actions,
stress/trust maxed) to prove that every evidence item, secret, location, character, contradiction and
every proof group of the solution is reachable — i.e. the case is fair and solvable. Case 001: 5
suspects, 3 witnesses, 1 expert, 31 evidence (5 red herrings), 24 claims (12 false), 12 contradictions,
13 secrets, 519 bilingual lines, 26-event timeline, 6 proof groups.

## 5. AI layer

* `providers.ts`: `anthropic` (official `@anthropic-ai/sdk`, default model `claude-opus-5-5`, low effort,
  cached system prompt, server-side refusal fallbacks, `refusal` stop reason handled), `openai`, `gemini`,
  `openai_compatible` (Ollama/LM Studio/vLLM/llama.cpp). `demo` needs nothing.
* `renderer.ts`: system prompt = actor rules + character card (cacheable); user prompt = mood, stance,
  memory, last 6 exchanges, presented evidence, **untrusted** player text in delimiters, line to deliver.
  Per-game token budget, request timeout, 3-strike circuit breaker (60 s), usage and cost per call.
* `guard.ts`: rejects empty/oversized output, fourth-wall breaks, wrong language, **locked spoiler terms**,
  times or numbers not present in the authorised line, and names of other people not in the line or the
  question. Rejections fall back to the authored line, so the player never sees a broken turn.

## 6. Server, persistence & security

* Anonymous players: HMAC-signed `r307_sid` cookie (httpOnly, SameSite=Lax, Secure when served over HTTPS).
* All POSTs require same-origin `Origin`; per-session rate limits (talk 40/min, other 120/min, new games
  10/min); 64 KB body cap; strict id/length validation; ids are UUIDs.
* Optimistic concurrency (version column) with retries; transcripts append-only.
* Strict CSP, `X-Frame-Options: DENY`, `nosniff`, referrer policy, permissions policy.
* SQLite via Node's built-in `node:sqlite` (no native build), loaded with `process.getBuiltinModule`
  so the bundler leaves it alone. Postgres migration path described in DECISIONS.md.

## 7. Frontend

Next.js App Router, React 19, no UI kit. Noir design system in `globals.css` (film grain, vignette, rain,
lamp flicker, paper files, stamps, typewriter). Procedural SVG portraits with breathing, blinking, tremor
and glance tells driven by mood; SVG scene art per location; WebAudio-synthesised ambience and SFX
(rain, room tone, heartbeat under stress). Panels: HQ briefing, Scenes, Interrogation, Evidence, Board
(drag pins, link threads), Timeline, Notebook (testimony + challenges + notes), Accuse, Report.
Full Arabic RTL via CSS logical properties and `dir`, Arabic typefaces (Amiri, IBM Plex Sans Arabic).

### Extension points prepared
* **Voice**: transcript lines carry `lineId`, mood, tell → map to TTS voices per character; mic permission
  already allowed in Permissions-Policy (`microphone=(self)`).
* **Animated avatars / 3D**: `PortraitSpec` + mood/tell events are renderer-agnostic; swap `Portrait.tsx`
  for a Live2D/Three.js component consuming the same props.
* **More cases**: `registerCase()`; every case must pass `validateCase()`.
