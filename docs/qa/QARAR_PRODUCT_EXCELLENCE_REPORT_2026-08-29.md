# Qarar — Product Excellence & Target-State Transformation Report

**Date:** 2026-08-29  
**Scope:** Qarar / qarar-ai-v10 only  
**Method:** repository inspection, live local health checks, API/UI smoke tests, role/isolation tests, and benchmark comparison.

## 1. Executive verdict

**Verdict: B — Good concept, major workflow/design improvements required.**

Qarar has a credible decision-intelligence foundation: evidence, criteria, deterministic scoring, sensitivity analysis, human approval, audit events, tenant isolation, bilingual UI, and a provider abstraction. The current product is still a platform framework rather than a complete outcome product. It helps a team produce a recommendation, but does not yet reliably carry the customer from business qualification through execution, benefit tracking, renewal, and learning.

**Overall Product Excellence: 68/100.**

The most important distinction is between *decision analysis* and *business outcome delivery*. Qarar is strong at the former and incomplete at the latter.

## 2. Customer outcome definition

The customer is not trying to “run an AI analysis.” The customer wants a defensible business decision that can be approved, executed, monitored, and audited. Buyers are executives or transformation leaders; operators are project managers, analysts, risk/compliance and architecture specialists; the accountable decision owner is an executive.

Jobs-to-be-done:

1. Frame a decision and its success metric.
2. Reuse known organizational context and retrieve authoritative evidence.
3. Compare viable alternatives with explicit assumptions and gates.
4. Obtain the right human approvals.
5. Convert the decision into owned, dated actions.
6. Measure whether the decision produced the intended outcome and reopen it when assumptions change.

## 3. Benchmark and reference model

The reference model combines proven patterns rather than copying features. Asana emphasizes goals linked to work, reusable workflows, feedback loops and stakeholder approvals ([Asana workflow management](https://asana.com/uses/workflow-management?gclsrc=aw.ds)). ServiceNow separates decision rules from code through decision tables and supports user/group approvals, notifications, branching and rollback ([Workflow Studio](https://www.servicenow.com/docs/r/build-workflows/build-workflows.html), [approval workflows](https://www.servicenow.com/docs/r/servicenow-platform/approvals/c_GeneApprovalsUsingWorkflows.html)). Palantir AIP demonstrates granular permissions, full audit trails, provenance, human checkpoints and feedback loops for AI-assisted operational decisions ([AIP ethics and governance](https://www.palantir.com/docs/foundry/aip/ethics-governance), [AIP architecture](https://www.palantir.com/docs/foundry/architecture-center/aip-architecture)). Power BI demonstrates role-oriented dashboards and governance for sensitive enterprise data ([Power BI dashboards](https://learn.microsoft.com/en-us/power-bi/explore-reports/end-user-dashboards), [tenant administration](https://learn.microsoft.com/en-us/power-bi/guidance/powerbi-implementation-planning-tenant-administration)).

### Product reference model

- **Customer goal:** approved, measurable business outcome.
- **Ideal journey:** discover → qualify → create decision brief → auto-enrich → validate evidence → define criteria/options → analyze → challenge → approve → execute → monitor → learn/review.
- **Information flow:** platform context + integrations + customer core facts + optional supporting documents, all with provenance and freshness.
- **AI boundary:** AI interprets documents, drafts alternatives and narratives; deterministic code owns identity, permissions, gates, arithmetic, state transitions, budgets and audit.
- **Human control:** named accountable owner approves; high-risk decisions require multiple approvers; every override requires rationale.
- **Enterprise model:** tenant isolation, project-level membership, least privilege, regional data/storage controls, exportable audit, retention and legal hold.
- **UX principles:** progressive disclosure, prefilled context, one primary next action, explainable result, visible uncertainty, recovery-first errors, RTL parity.

## 4. Current product assessment

### Strengths to preserve

- Deterministic weighted scoring and explicit missing-value policy in `backend/app/services/tools/scoring.py`.
- Mandatory gates retain numeric scores while preventing disqualified recommendations.
- Evidence provenance and trust metadata in Knowledge Fabric.
- Criteria compiler and sensitivity scenarios.
- Human approval and automatic action creation.
- Tenant isolation and role gates; recent project membership and name-only visibility controls.
- Fallback from live AI to mock with an audit warning.
- Bilingual Next.js UI and server-side BFF routing.
- 121 backend tests, TypeScript validation and lint passing.

### Significant findings

#### Finding 1 — Outcome workflow is incomplete (P1, High)

**Evidence:** the main lifecycle is case creation → evidence → analysis → approval → actions. There is no first-class qualification, benefit baseline, execution confirmation, KPI monitoring, renewal or post-decision review model.  
**Benchmark pattern:** Asana connects goals, work and feedback; ServiceNow models multi-step flows, waits, branching, notifications and rollback.  
**Impact:** the product can produce a good recommendation but cannot prove the recommendation delivered value.  
**Recommendation:** add Decision Brief, Outcome Contract (baseline, target, owner, measurement source), execution milestones, benefits register, review cadence and closure/renewal states. **Complexity: High.**

#### Finding 2 — Evidence completeness is not outcome-aware (P1, Medium)

**Evidence:** the current evidence plan can miss roadmap, stakeholder, strategy and risk material even when files exist; the test report records this gap.  
**Recommendation:** classify required evidence by decision type, freshness and materiality; show “why this evidence is needed,” allow an explicit waiver, and block approval only on truly mandatory gaps.

#### Finding 3 — AI is provider-aware but not yet production-governed (P0, High)

**Evidence:** Gemini REST support and a provider/model catalog now exist, while most runtime behavior still relies on a mock fallback; model selection is informational and server configuration remains static.  
**Risk:** inconsistent output schemas, rate limits, latency, cost and model drift can change recommendations.  
**Recommendation:** create an AI gateway with provider adapters, structured-output validation, model policy per task, retry/circuit-breaker, redaction, prompt/version registry, eval set, per-tenant budgets and human-visible provenance. Keep scoring deterministic.

#### Finding 4 — Password reset is development-safe but email delivery is incomplete (P0, Medium)

**Evidence:** request/confirm APIs issue a one-time, expiring token; non-production responses expose the token for testing. There is no production mail provider, template, delivery event or anti-abuse control.  
**Recommendation:** integrate a transactional email provider, never return tokens outside development, add generic responses, rate limits, token cleanup, abuse telemetry and an end-to-end email test.

#### Finding 5 — Project membership is stronger than legacy case paths (P0, Medium)

**Evidence:** case access now checks project membership, but legacy records without memberships remain fully visible for compatibility and some non-project paths are tenant-scoped.  
**Impact:** migration mistakes can create broader access than intended.  
**Recommendation:** backfill owner membership for every project, reject project cases without a membership policy, add authorization tests for every case/evidence/action endpoint, and remove the legacy bypass after migration.

#### Finding 6 — UI is dashboard-first rather than decision-first (P1, Medium)

**Evidence:** many routes expose modules (knowledge, cost, connect, developer, live) before a guided decision brief; the new provider selector does not persist a selection.  
**Recommendation:** make “My decisions” and the next required action the home experience; use progressive disclosure and role-specific work queues. Persist provider/model policy server-side with admin approval.

#### Finding 7 — Arabic parity needs semantic QA (P1, Medium)

**Evidence:** shared RTL/LTR direction exists, but known defects include `$0.000` cost display, mixed currency/number formatting, generic English-derived narratives, and the graphical logo fallback.  
**Recommendation:** add locale snapshots and Playwright checks for RTL tables, dates, currency (SAR), long Arabic labels, AI output, PDF export and previous/next navigation.

#### Finding 8 — Serverless durability and operations need production proof (P0, High)

**Evidence:** local object storage is explicitly ephemeral; SQLite is used locally; S3-compatible support exists but runtime health must prove configuration. AI rate limits are in-process.  
**Recommendation:** production Postgres/pgvector, durable object storage, shared rate-limit store, background worker/queue for ingestion and analysis, migrations in CI, tracing, alerting, retention and disaster recovery drills.

## 5. Ideal future workflow

1. **Outcome intake:** user selects a business outcome and receives a concise decision brief template.
2. **Context reuse:** organization, prior decisions, policies and integrations prefill known fields.
3. **Qualification:** deterministic checks confirm decision owner, deadline, materiality, jurisdiction and required stakeholders.
4. **Evidence plan:** system requests only missing core facts; optional evidence improves confidence but is not silently treated as complete.
5. **Enrichment:** connectors retrieve approved official data; documents are parsed with citations and freshness.
6. **Option workshop:** AI drafts options; the owner accepts, edits or adds options. No AI option becomes authoritative without confirmation.
7. **Criteria and gates:** deterministic compiler proposes a framework; owner accepts it; compliance/security gates run before ranking.
8. **Analysis:** specialists run in parallel only when relevant; scoring, sensitivity and uncertainty are deterministic; AI writes explanations.
9. **Challenge:** critic identifies assumptions, missing evidence, reversal conditions and conflicts.
10. **Approval:** named approver(s) review a one-page recommendation, evidence drawer, scenarios and dissent; approval requires explicit rationale.
11. **Execution:** approved decision creates milestones, owners, dependencies, notifications and an outcome contract.
12. **Monitoring:** events or scheduled reviews update KPI progress; exceptions reopen or escalate the decision.
13. **Learning:** actual outcome, lessons and overrides feed evaluation datasets and future templates.

## 6. Target architecture

**Current:** Next.js BFF → FastAPI routers → SQLAlchemy database → synchronous orchestration → local/S3 storage → optional LLM/mock.

**Target:** Next.js role-oriented workspace → API gateway/BFF → FastAPI domain services → Postgres + pgvector → queue/worker for ingestion and analysis → AI gateway (Gemini/GPT/Claude adapters) → connector/MCP layer → durable object storage → event/audit bus → observability and policy engine.

Retain deterministic scoring, criteria and gates. Replace synchronous long-running analysis with resumable jobs. Add an outbox/event model for action creation, notifications and monitoring. Keep provider secrets server-side and record model/prompt/version, latency, tokens, cost, citations and fallback reason for every generation.

## 7. Automation opportunities

| Trigger | Processing | Human checkpoint | Failure handling |
|---|---|---|---|
| New decision brief | classify type, owner, materiality | confirm scope | retry enrichment, show missing fields |
| Evidence uploaded | scan, extract, cite, freshness | waive/accept evidence gap | quarantine unsafe file |
| Analysis complete | generate recommendation package | approve/reject/override | fallback + visible warning |
| Approval | create milestones and notifications | confirm owners/dates | idempotent outbox retry |
| KPI breach/review date | reopen or escalate | accountable owner decision | escalation policy + audit |

## 8. Data strategy

- **Platform-owned:** criteria catalog, decision templates, gate definitions, agent registry, locale strings, policy metadata.
- **Automatically retrieved:** official regulations, approved enterprise systems, connector data, model usage telemetry.
- **Customer core:** objective, constraints, budget, decision owner, deadline, success metric.
- **Supporting:** documents, stakeholder notes, estimates, optional benchmarks.

Every field should expose source, timestamp, confidence/freshness and whether it is mandatory.

## 9. Scorecard

| Category | Score |
|---|---:|
| Customer outcome alignment | 72 |
| Product strategy | 70 |
| Business workflow | 63 |
| Workflow completeness | 52 |
| UX | 66 |
| UI | 70 |
| Arabic RTL | 68 |
| Architecture | 70 |
| AI architecture | 61 |
| Agent architecture | 70 |
| Automation | 58 |
| Integrations | 55 |
| Data strategy | 65 |
| Enterprise readiness | 72 |
| Scalability | 55 |
| Reliability | 67 |
| Production readiness | 61 |
| **Overall** | **68** |

## 10. Transformation roadmap

### Phase 1 — Critical foundation (P0)

- Finish membership backfill and authorization tests for every resource endpoint.
- Production password-reset email, abuse controls and audit events.
- AI gateway with Gemini adapter, schema validation, budgets, rate-limit/circuit-breaker and model/prompt registry.
- Postgres, durable storage, migrations and background jobs.
- Fix SAR currency, RTL, logo and error/loading/recovery states.

### Phase 2 — Production excellence (P1)

- Decision Brief and Outcome Contract.
- Qualification/evidence completeness engine.
- Approval packages, dissent and escalation.
- Execution milestones, notifications, KPI review and benefits tracking.
- Full browser/mobile/RTL accessibility and performance suite.

### Phase 3 — Competitive advantage (P2)

- Industry decision templates and benchmark libraries.
- Connector marketplace and MCP governance.
- Portfolio view linking decisions to strategic goals and benefits.
- Calibrated recommendation quality/evaluation dashboards.

### Phase 4 — Future innovation (P3)

- Continuous decision monitoring and proactive reversal alerts.
- Organization-specific decision memory and reusable context.
- Simulation/forecasting and controlled agentic execution with mandatory checkpoints.

## 11. Top 10 highest-value changes

1. Outcome Contract + benefits tracking.
2. Complete project/case/evidence authorization migration.
3. Production AI gateway and evaluation harness.
4. Durable Postgres/object storage/queue architecture.
5. Decision Brief progressive onboarding.
6. Evidence completeness/freshness and waiver model.
7. Production password-reset email flow.
8. Approval package with dissent, escalation and audit export.
9. Arabic/English semantic QA and SAR formatting.
10. Portfolio dashboard linking decisions, actions and strategic goals.

## 12. Top 10 less-obvious gaps

1. No measurable definition of “decision success” after approval.
2. No systematic tracking of forecast versus actual benefit.
3. Legacy membership bypass can undermine least privilege.
4. Rate limits and budgets are process-local, not distributed.
5. Model/provider drift can alter recommendations without a policy record.
6. Evidence freshness and regulatory version changes are not first-class.
7. No explicit dissent/ minority recommendation workflow.
8. No formal decision renewal/reversal process.
9. Optional evidence can create false confidence if gaps are not visible.
10. Synchronous analysis and local ephemeral storage limit reliable enterprise operation.

## 13. Final questions

1. **From zero:** build an outcome-led decision workspace with qualification, enrichment, deterministic evaluation, AI explanation, human approval, execution and measurement as one loop.
2. **Biggest assumptions:** that creating a case means the decision is well-framed; that uploaded evidence is sufficient; that a recommendation is the outcome; and that a provider fallback is acceptable without a quality policy.
3. **Manual work to remove:** repeated context entry, evidence classification, option drafting, stakeholder routing, action creation, reminders, KPI collection and audit-pack assembly.
4. **Missing stages:** qualification, enrichment, execution, monitoring, renewal, escalation and benefits realization.
5. **Remove/reduce:** module-first navigation, duplicate legacy knowledge paths, unnecessary specialist calls and any mandatory field that the platform can derive.
6. **AI used incorrectly:** AI should not own arithmetic, permissions, gates, state transitions or exact compliance conclusions.
7. **AI opportunities:** document extraction, option drafting, evidence gap explanation, narrative localization, anomaly detection and review summarization.
8. **Integrations:** yes—official regulatory sources, ERP/CRM/project systems, email/calendar, object storage, queue, observability and governed MCP tools materially improve the outcome.

## Consultant conclusion

Qarar is on the correct path, but its next release must be organized around **measurable business outcomes**, not additional analysis modules. Preserve the deterministic and auditable core; redesign the customer journey around qualification → decision → execution → measured result.

## 14. Production deployment verification (2026-08-29)

The approved direct Vercel deployment was completed without GitHub. The primary frontend alias is `https://qarar-ai-v10.vercel.app`; the backend is `https://qarar-ai-backend.vercel.app`. Smoke checks returned HTTP 200 for the home page, login, forgot-password page, deployment health, backend health, readiness, and the generic password-reset request contract. Production health reported PostgreSQL and configured S3-compatible object storage. The accidental temporary Vercel project named `backend` was not used as the canonical alias and was not deleted.

## 15. Master-prompt audit coverage

### UX/UI and design-system audit

The interface has a coherent visual language, bilingual labels, progressive case views and recovery links. The main UX weakness is module-led navigation: a first-time executive must understand cases, knowledge, criteria and agents before understanding the next business action. Replace this with outcome-led intake, one primary next action, explicit empty/loading/error states and a one-page approval package. Add keyboard/focus testing, accessible names, responsive tables and consistent confirmation/undo patterns.

### Arabic RTL and English audit

RTL direction exists, but parity must be tested semantically: mixed Arabic/English model names, Latin identifiers, dates, percentages, SAR amounts, evidence citations, long organization names, table overflow, exports and generated narratives. Use locale-aware formatting, keep identifiers LTR, and test both locales with the same fixtures. RTL is complete only when the entire decision journey—not just the shell—passes these checks.

### Business workflow gap matrix

| Stage | Current state | Classification | Required change |
|---|---|---|---|
| Qualification | implicit in case creation | Missing | outcome, owner, deadline, materiality and jurisdiction gate |
| Evidence enrichment | upload/search oriented | Incomplete | freshness, required-vs-supporting evidence and waiver |
| Recommendation | strong analysis core | Incomplete | confidence, dissent, reversal conditions and executive brief |
| Approval | present | Incomplete | multi-approver policy, delegation, escalation and SLA |
| Execution | actions can be created | Incomplete | milestones, dependencies, notifications and idempotent events |
| Benefits realization | absent | Missing | baseline, target, KPI source, review and reopen workflow |

### AI and automation boundary

Use deterministic code for identity, authorization, arithmetic, gates, state transitions, budgets and audit. Use AI for extraction, option drafting, summarization, translation and anomaly explanation. Use RAG/MCP only for authoritative, permissioned external knowledge. Use multiple agents only where specialist context changes the result. Every AI call needs schema validation, timeout/retry policy, prompt/model version, redaction, cost and fallback reason. ServiceNow’s decision-table pattern separates reusable business logic from execution flows; Asana connects goals, work and approvals; Palantir emphasizes provenance, responsibility and auditable checkpoints ([ServiceNow decision tables](https://www.servicenow.com/docs/r/build-workflows/workflow-studio/create-decision-table-in-decision-designer.html), [Asana workflow management](https://asana.com/uses/workflow-management?gclsrc=aw.ds), [Palantir AI governance](https://www.palantir.com/docs/foundry/aip/ethics-governance)).

### Live test evidence

- Local health: `/health` = `ok`; `/api/deployment-health` = `ready`.
- Password reset: disposable registration → initial login → reset request → one-time confirmation → new login succeeded → old password rejected.
- Backend regression: **121 passed**.
- Frontend: typecheck passed; lint passed with five pre-existing React Hook dependency warnings and zero errors.
- Developer dashboard: corrected to show deployment health as `ok`; case data remains session-protected and prompts for login.

## 16. Required-finding register

| ID | Finding | Evidence | Priority | Complexity | Recommended option |
|---|---|---|---|---|---|
| F-01 | Outcome loop stops at recommendation | no outcome/KPI/renewal entities | P1 | High | add Outcome Contract and benefits loop |
| F-02 | Production reset delivery incomplete | API flow exists; mail provider/template/abuse controls not confirmed | P0 | Medium | transactional email with one-time links and delivery audit |
| F-03 | AI governance incomplete | provider catalog exists; policy/budget/eval controls not centralized | P0 | High | server-side AI gateway with structured contracts and evals |
| F-04 | Executive onboarding is module-led | user navigates concepts before outcome framing | P1 | Medium | outcome-first Decision Brief wizard |
| F-05 | Durable enterprise runtime gap | local SQLite/ephemeral storage; synchronous work remains | P1 | High | Postgres, durable storage, queue/worker and observability |
| F-06 | RTL semantic parity unproven | shell is bilingual; mixed data/export matrix incomplete | P1 | Medium | locale fixtures plus browser/export regression suite |

For each finding, the evidence and recommendation define business, customer and technical impact. Alternatives are to defer (lower short-term cost, higher operational risk) or run a scoped pilot (lower delivery risk, slower coverage). The recommended options are the right balance for production readiness.

## 17. Final consultant verdict

**B — Good concept, major workflow/design improvements required.** Qarar’s deterministic, auditable decision core is a sound foundation. The product should now become an outcome system that qualifies the decision, executes it, measures value and learns from the result.
