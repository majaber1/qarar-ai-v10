# Implementation plan (M0–M5)

The referenced master spec was unavailable (DECISIONS D-001); milestones were defined from the brief.

| Milestone | Scope | Exit criteria |
|---|---|---|
| **M0 Foundation** | Repo layout, Next.js/TS strict, typecheck, security headers, SQLite, env config, docs skeleton | app boots, health endpoint OK |
| **M1 Case Truth & engine** | Domain model, Case 001 world (evidence, locations, claims, contradictions, timeline, solution), registry with deep-freeze, validator + solvability proof, game rules, clock, forensics, director | `validate:case` OK; engine unit tests |
| **M2 Characters & AI** | 9 characters with personas, secrets, lies, reactions (EN/AR); intent classifier; emotion engine; memory; providers (Anthropic/OpenAI/Gemini/compatible/demo); renderer with guard, budget, breaker | interrogation + injection + AI-mock unit tests |
| **M3 Gameplay UI** | Title, briefing, scenes, interrogation room, evidence lab, board, timeline, notebook & challenges, accusation, report; i18n + RTL; audio; portraits | full manual playthrough |
| **M4 Persistence, security, API** | Sessions, rate limits, origin checks, optimistic concurrency, transcripts, AI usage log, save/resume | persistence & security tests |
| **M5 QA & release** | Playwright E2E (EN, AR, mobile, resume, errors, injection, accusations), screenshots, video, Docker, docs, cost model, roadmap | TEST_REPORT.md with real results |

Status per milestone: see PROGRESS.md.
