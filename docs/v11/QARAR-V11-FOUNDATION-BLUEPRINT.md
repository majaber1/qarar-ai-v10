# Qarar V11 — Foundation Architecture Blueprint

**Status:** Draft for review. No implementation started. V10 (`v10-phase1b-closed`, commit `7bffdb1`) is untouched and remains the production baseline.
**Branch:** `v11-foundation-blueprint` (isolated for documentation only — not merged, not deployed).

---

## 0. Before anything else: two corrections to the brief

The brief asked to "challenge the architecture" before accepting it. Two of the source lists don't survive that challenge as-is. Both corrections shape everything downstream, so they're stated up front rather than buried in section C/E.

### 0.1 The candidate "Decision Type" list mixes three different dimensions

Look at the candidate families again: *Procurement & Sourcing, Technology & Architecture, Vendor Selection, Investment & Funding, Portfolio Prioritization, Strategy, Risk & Compliance, Cybersecurity, Finance, Operations, Projects/Programs, HR/Workforce, Infrastructure/Facilities, Product/Innovation, Commercial/Sales, Go/No-Go, Exception/Waiver.*

Several of these aren't decision *archetypes* at all — they're **Functional Domains** (dimension 3 in the brief's own context model) or **Methods** (section 2) wearing a family costume:

- **Technology & Architecture, Cybersecurity, Infrastructure/Facilities, HR/Workforce, Finance, Operations** describe *where* a decision happens, not *how it's shaped*. "Choose AWS vs Azure" and "choose an MDR vendor" are both, structurally, a vendor-comparison-against-criteria decision — the only thing that differs is the domain tag and which playbook overlay attaches. Modeling them as separate families would immediately recreate the rejected `TechnologyDecisionEngine` / `CybersecurityDecisionEngine` pattern one abstraction layer up.
- **Go/No-Go** isn't a family, it's a *decision shape* (a single binary gate at the end of an evaluation) that can terminate an Investment decision, a Site Selection decision, or a Program decision. Modeling it as a family would mean every other family needs a "…, or Go/No-Go version" duplicate.
- **Vendor/Supplier Selection** and **Procurement & Sourcing** are the same archetype (compare options against criteria to pick a supplier/route), just entered from different trigger words.

**Correction:** collapse the 17 candidates into **8 orthogonal Decision Families**, defined by evidence shape + governance shape, not subject matter. See Section C. Proof this is the right cut: 8 of the 12 validation scenarios (Section N) collapse into a single family (Sourcing & Vendor Decisions) — which is exactly the intended outcome ("can one architecture support all 12 without scenario-specific code?").

### 0.2 The candidate "Method" list mixes primitives, transforms, and allocators as if they compete

Gates, MCDA, AHP, TCO, NPV/ROI, Risk Analysis, Scenario Analysis, Sensitivity Analysis, Prioritization, Constraint Optimization, Portfolio Optimization, Go/No-Go, Rules/Policy Evaluation — presented as a menu to pick one from — would force the Method Router to make an artificial single choice for decisions that legitimately need several of these at once (which the brief's own examples already show: "Enterprise Software Procurement: Compliance Gates + TCO + MCDA + Risk + Scenario Analysis").

**Correction:** methods aren't alternatives, they **compose into a pipeline**. See Section E/F — a Method Pack is an ordered list of Method Modules, not a single algorithm selection.

These two corrections are the load-bearing decisions in this document. Everything else follows from them.

### 0.3 Eight concepts that must never collapse into one another

Revision feedback flagged that an earlier draft blurred "Decision Family" and "Decision Type" together. They — and six other concepts that are easy to conflate — are kept structurally distinct below. Each row names which table (Section L) owns the concept, so "distinct" is enforced by schema, not just by prose.

| Concept | Definition | Example | Owning table |
|---|---|---|---|
| **Organization Context** | The resolved snapshot of *an organization's own profile* across every dimension below. Belongs to the org, not to any single decision. | "Ministry of X: Government / Higher Education / KSA" | `ContextProfile` |
| **Sector / Industry** | One *dimension* inside Organization Context. Never a decision family, never a code branch. | "Higher Education" | `ContextProfile.industry` |
| **Functional Domain** | Another dimension inside Organization Context (overridable per decision). | "IT Infrastructure", "Cybersecurity" | `ContextProfile.functional_domain` / per-decision override |
| **Decision Family** | The architecture-level *shape* grouping — fixed at 8 (+1 fallback), rarely changes, drives default governance/method-pack shape. | "Sourcing & Vendor Decisions" | `DecisionFamily` (small, near-static reference table) |
| **Decision Type** | A specific, named catalog entry belonging to exactly one Family, carrying its own default evidence/gate/method-pack template. The catalog *grows* over time — including via promotion from Custom/Unclassified (Section C.1). | "Procurement Route Selection" (belongs to Family 1) | `DecisionTypeCatalogEntry` |
| **Method Pack** | An ordered pipeline of Method Modules resolved *for one decision instance*. | `gate → TCO → MCDA → risk` | `MethodPack` + `MethodPackStage` |
| **Playbook** | A context-matched configuration overlay (evidence/gates/criteria/method-pack override/governance) that can stack with other Playbooks on the same decision. | "Saudi Government Enterprise Software Procurement" | `Playbook` |
| **Regulatory Overlay** | A *specialized kind* of Playbook whose trigger is a law/regulation/standard rather than internal policy, needing its own citation/effective-date tracking. Modeled as `Playbook.source_type = REGULATION` (not a separate table) because it resolves through the identical context-match + merge mechanism as any other Playbook — but the catalog UI and the review workflow always present it as a distinct kind, never mixed into "policy." | "NCA cybersecurity controls" | `Playbook` (discriminated by `source_type`) |

The reason Regulatory Overlay shares a table with Playbook instead of getting its own is deliberate: giving it a separate table would mean the Method Router and Playbook resolver need two merge code paths instead of one — reintroducing exactly the kind of special-casing this architecture exists to avoid. The distinction is preserved where it matters (data field, catalog presentation, legal versioning fields) without duplicating the resolution mechanism.

---

## A. Executive Product Model

Qarar V11 is not a set of decision tools. It is one thing: **a Decision Operating Loop**, applied consistently regardless of subject matter:

```
Evidence → Structured Analysis → Recommendation → Human Decision → Action → Outcome → Decision Memory
```

The product's value is that this loop is *always the same shape*, always auditable the same way, and always improves (via Decision Memory) the same way — whether the case is a SAR 40M tender award or a two-person team's tool choice. Sector, jurisdiction, and organization type change the *content* poured into the loop (which evidence is required, which gates apply, which criteria are pre-seeded) — never the loop's *shape*, and never Qarar's source code.

---

## B. Architecture Principles

1. **One engine, many configurations.** No `GovernmentDecisionEngine`, no `TelecomDecisionEngine`. Sector/context is data the engine reads, never a code path the engine branches on.
2. **Composition over branching.** A decision instance is a composition of `Context + Decision Type + Playbook(s) + Method Pack`. None of these four are subclasses of each other; they're independently resolved and independently versioned.
3. **The data model is the contract.** Orchestration code is allowed to know about `Criterion`, `EvidenceItem`, `Gate`, `MethodModule` — never about `"government"` or `"retail"` as string literals in `if`/`else`.
4. **Provenance is mandatory, not optional.** No criterion, evidence item, weight, or score may exist in the system without a traceable origin. This is enforced at the schema level (non-nullable `origin` fields), not just convention.
5. **Missing ≠ assumed.** Absence of evidence is a first-class state (`UNKNOWN`), never silently defaulted, never fabricated by AI.
6. **Recommendation ≠ Decision.** These are two different tables, two different permission sets, two different audit trails. An AI recommendation is immutable once produced; a human decision references it but is a separate record.
7. **Complexity lives in the engine; simplicity is contractual in the UX.** The schema can carry arbitrary richness. The default user path is five steps, always (Section M).
8. **Playbooks are data.** A playbook is a configuration row plus JSON payload, never a new module, class, or deployment.
9. **Extend by registration, not modification.** New Method Modules, new Decision Type entries, new Evidence connectors register into existing registries. The orchestrator core does not change size or shape as the catalog grows.
10. **Small reversible core first.** Every advanced capability named in Section L2 (optimization solvers, connectors, semantic memory, full ontology graph) is a pluggable extension point from day one, but none of them ship in the MVP load-bearing path.

---

## C. Decision Taxonomy — 8 Families + 1 Fallback (not 17)

Families are the fixed, architecture-level shape grouping. **Decision Types** are the specific, named catalog entries that live inside a family (Section 0.3) — the catalog of Types is expected to grow over time (including via promotion from Custom/Unclassified, Section C.1); the 8 Families essentially never do, because a Family is defined by evidence/governance *shape*, not subject matter.

| # | Family | Example Decision Types inside it | Typical intent | Outcome type | Supports playbooks |
|---|---|---|---|---|---|
| 1 | **Sourcing & Vendor Decisions** | Procurement Route Selection, Vendor/Supplier Selection & RFP Evaluation, Build vs Buy vs Outsource, Contract Renewal/Exit | Choose among competing options (vendors, routes, platforms, build/buy) to fulfill a need | Selected option + contract/route terms | Yes — heaviest playbook use (procurement policy, budget rules, vendor eligibility) |
| 2 | **Investment & Portfolio Decisions** | Single Investment Go/No-Go, Portfolio Prioritization & Budget Allocation | Allocate finite capital/budget across one or many candidates | Funded/rejected list, or single approve/reject | Yes — funding thresholds, strategic-alignment weighting |
| 3 | **Modernization & Replacement Decisions** | Platform/System Replacement, Technology Refresh | Replace, retire, or upgrade an existing system/asset/platform | Migration/replace plan + sunset date | Yes |
| 4 | **Risk, Compliance & Exception Decisions** | Risk Acceptance, Policy Exception/Waiver | Accept a risk, grant a policy exception, approve a temporary deviation | Approved/rejected exception with expiry & review conditions | Yes — policy-heavy |
| 5 | **Location & Asset Decisions** | Site/Facility Selection, Physical Asset Acquisition/Disposal | Choose a site, facility, or physical asset | Selected location/asset | Yes |
| 6 | **Organizational & Workforce Decisions** | Organizational Restructuring, Workforce/Staffing Decision | Restructure, change operating model, workforce decisions with multiple stakeholder-impacted options | Approved organizational change | Yes |
| 7 | **Strategic & Commercial Decisions** | Market Entry/Exit, Pricing Decision, Strategic Option Selection, Product/Innovation Investment | High-ambiguity direction-setting: market entry/exit, pricing, product bets, strategic option choice | Chosen strategic direction | Partially — lighter gates, heavier scenario/strategic-alignment weighting |
| 8 | **Program/Project Decisions** | Stage-Gate Continuation, Project Prioritization, Scope Change Approval | Stage-gate continuation, project selection/prioritization within a program, scope change approval | Continue/stop/replan | Yes — milestone-driven |
| 9 | **Custom / Unclassified Decision** (fallback, not a content family — Section C.1) | *(none pre-defined; exists to hold ad hoc decisions until proven)* | Anything the classifier can't confidently map to Families 1–8 | Whatever the ad hoc method pack produces | No fixed playbook; may synthesize a temporary one |

**Domain, Industry, Jurisdiction, Cybersecurity, Technology, Finance-as-a-function, HR-as-a-function are explicitly *not* families** — they are Context tags and Playbook-matching keys (Section D). "Technology & Architecture" decisions like AWS-vs-Azure are Family 1 with a `functional_domain=Technology` tag; an MDR vendor selection is also Family 1 with `functional_domain=Cybersecurity`. This is deliberate and is the mechanism that keeps the family count from growing per-domain.

**Per-type definition template** (one row per Decision Type, not per Family; abbreviated here for the "Procurement Route Selection" type as the worked example):

```yaml
canonical_name: procurement_route_selection
family: sourcing_vendor_decision            # FK to DecisionFamily — not a duplicated shape definition
description: >
  Selecting among competing procurement routes/vendors/platforms to fulfill
  a defined need, under applicable procurement and compliance constraints.
typical_intent: "Which option best satisfies our requirement at acceptable cost/risk?"
suitable_methods: [gate_evaluation, financial_tco, weighted_mcda, risk_scoring, scenario_analysis]
evidence:
  required: [requirement_definition, options_identified, cost_data]
  optional: [vendor_financial_health, references, compliance_certificates]
common_gates: [budget_availability, procurement_route_eligibility, vendor_eligibility, security_clearance]
criteria_sources: [playbook, policy, user_objective, historical]
outcome_type: selected_option_with_terms
supports_playbooks: true
status: CONFIRMED                            # vs PROMOTED_FROM_CUSTOM, see C.1
```

### C.1 Custom / Unclassified Decision — first-class fallback, not an afterthought

Family 9 exists specifically so the system never has to force a decision into the wrong shape just because nothing in the catalog fits confidently. Flow:

1. **Classification runs, confidence is scored.** If the top Decision Type match's confidence is below threshold (or two+ Types score near-equally with no clear winner), the system does **not** silently pick the highest-scoring guess.
2. **Minimum clarification, not a full intake form.** The system asks only what's needed to either (a) resolve to an existing Type after all, or (b) confirm this is genuinely novel. One or two targeted questions, not the full Smart Intake form again.
3. **Temporary framework construction.** If still unclassified, a `DecisionTypeCatalogEntry` row is created with `status=CUSTOM_TEMPORARY`, `family_id = Custom/Unclassified`, and a **synthesized minimal Method Pack** (typically: a generic gate stage if any hard constraint was mentioned, plus a Weighted MCDA scorer seeded only from the user's own stated objectives — `origin=USER_OBJECTIVE` criteria, nothing invented). No Playbook is assumed; evidence needs are derived generically (what does the user say they need to know?) rather than pulled from a template that doesn't exist yet.
4. **The decision still runs through the exact same orchestrator, `Recommendation`, `HumanDecision`, and Decision Memory pipeline as any other decision.** Nothing downstream of Method Pack resolution knows or cares that this one was synthesized rather than templated.
5. **Promotion path.** If a `CUSTOM_TEMPORARY` Decision Type is used again (a human-reviewed threshold — e.g., a person, not an automatic count, decides "this keeps happening, make it real"), it can be promoted: `status` moves to `CONFIRMED`, it's assigned a proper Family (possibly one of the existing 8; a 9th *content* family is only added if a human architect deliberately decides the existing 8 truly don't fit — this should be rare enough to need a person to say so), and its ad hoc Method Pack becomes a named, reusable template. This is exactly how the Decision Type catalog is *meant* to grow — not by a development team pre-guessing every possible decision up front.

Section N.1 demonstrates this mechanism against a 13th, deliberately-uncataloged scenario.

---

## D. Context Model

Context is a **vector of independent dimensions**, not a hierarchy and not a lookup key into a sector-specific table. Each dimension is its own extensible catalog table; a `ContextProfile` is a row referencing one value per dimension (nullable where not applicable).

| Dimension | Examples | Extensible by |
|---|---|---|
| Organization Type | Government, Semi-Government, Private, Listed, SME, Non-Profit, Regulated Entity | Admin config |
| Industry / Sector | Technology, Telecom, Banking, Healthcare, Higher Education, Retail, Energy, Construction, ... | Admin config |
| Functional Domain | IT, Cloud, Cybersecurity, Procurement, Finance, HR, Strategy, Operations, Legal, Projects, Asset Management | Admin config |
| Jurisdiction | Saudi Arabia, GCC, ... | Admin config |
| Regulatory/Policy Overlay | Government Procurement Law, NCA cybersecurity controls, internal procurement policy, budget circulars | Attached via Playbook, not the ContextProfile itself |

**Why regulatory context is not embedded in the ContextProfile:** regulations change independently of organization identity, apply to multiple dimension combinations at once, and need their own version history. They are modeled as Playbook overlays (Section H) that *match against* a ContextProfile, not fields *on* it. This is what lets "Cybersecurity requirements" show up for a Government × IT decision without a `Government` object needing to know anything about cybersecurity.

A `ContextProfile` is resolved once per organization (with per-decision override allowed for edge cases — e.g., a single joint-venture project with a different jurisdiction) and is snapshotted onto every `DecisionInstance` at creation time, so later changes to an org's profile don't retroactively rewrite historical decisions' recorded context.

---

## E. Decision Method Library — composable, not exclusive

Methods are grouped into four roles. A Method Pack is an **ordered pipeline** across these roles, not a single pick:

| Role | Methods | Behavior |
|---|---|---|
| **1. Gates** | Mandatory rules, policy/eligibility checks, budget-availability checks | Pass/fail, evaluated first; failing a mandatory gate can stop the pipeline or flag the option as ineligible |
| **2. Scorers** | Weighted MCDA, Financial Analysis (TCO/NPV/ROI/payback), Risk Analysis, AHP/Pairwise (weight-derivation feeding MCDA) | Produce per-option, per-criterion scores or a derived weight set; multiple scorers can feed the same MCDA criterion set |
| **3. Stress-testers** | Scenario Analysis, Sensitivity Analysis | Applied *after* scoring, to test robustness of the leading option under changed assumptions; optional, additive |
| **4. Allocators** | **Basic Constrained Prioritization** (MVP — see naming note below), **Portfolio Optimization (LP/MIP)** (deferred) | Only invoked when the decision is multi-candidate and resource-constrained (Family 2 decisions); consumes the Scorer outputs for every candidate as its objective input |

**Naming discipline — this matters.** The MVP's allocator is a **ranked-greedy pass under a hard budget constraint**: sort candidates by score, fund top-down until the budget is exhausted. That is not optimization in any rigorous sense (it doesn't explore trade-offs, can't guarantee a globally optimal allocation, and can't handle interacting/mutually-exclusive constraints). It is registered, labeled, and documented everywhere as **`basic_constrained_prioritization`** — never as "portfolio optimization," "the optimizer," or anything implying solver-grade guarantees. True **Portfolio Optimization** (LP/MIP, or equivalent) is a **separate, deferred** Method Module (Section P) that is only introduced later as a deliberate decision to bring in a proven solver — at which point it *replaces* `basic_constrained_prioritization` as a drop-in Allocator-role module (same contract, Section F), not a rewrite of anything upstream.

`Go/No-Go` is not a method in its own right — it is a Gate Evaluation whose entire pipeline is one gate, and/or an MCDA run with a single accept/reject threshold instead of a ranked list. `Rules/Policy Evaluation` is the same primitive as a Gate.

**Example packs** (data, not code):

```yaml
pack: enterprise_software_procurement_default
stages:
  - role: gate,    module: compliance_gate,      required: true
  - role: scorer,  module: financial_tco,        feeds_criterion: cost
  - role: scorer,  module: weighted_mcda
  - role: scorer,  module: risk_scoring,          feeds_criterion: risk
  - role: stress,  module: scenario_analysis,     optional: true

pack: portfolio_funding_default
stages:
  - role: scorer,     module: weighted_mcda        # strategic prioritization score
  - role: stress,     module: scenario_analysis
  - role: allocator,  module: basic_constrained_prioritization, constraint: total_budget
  # NOTE: not portfolio optimization — ranked-greedy under a hard budget cap.
  # Swapping in `portfolio_optimization_lp` later requires no change above this line.

pack: risk_exception_default
stages:
  - role: gate,   module: policy_gate
  - role: scorer, module: risk_scoring
  - role: gate,   module: exception_expiry_gate     # not pass/fail on the decision, but sets a mandatory review date
```

---

## F. Method Router Design

**Step 0 — classification, before any Method Pack resolution.** The classifier proposes a Decision Type (and therefore a Family) with a confidence score. Below threshold, or a near-tie between two Types, routes to the Custom/Unclassified flow (Section C.1) instead of forcing the top guess — Method Pack resolution below then runs against a *synthesized* `DecisionTypeCatalogEntry` exactly as it would against a catalog one. This is the only branch point in the router that isn't a pure data lookup, and it branches on confidence, never on a Context value.

Once a Decision Type (catalog or synthesized) is settled, Method Pack resolution order is (first match wins per stage-role, but stages themselves always run in the fixed role order Gates → Scorers → Stress → Allocators):

1. Does an applicable **Playbook** explicitly override the Method Pack for this Decision Type + Context? Use it.
2. Else, use the **Decision Type's default Method Pack template** (Section C) — for a `CUSTOM_TEMPORARY` Type this is the pack synthesized in Section C.1 step 4, not a pre-authored template.
3. Else, fall back to the **generic pack**: `[compliance_gate?, weighted_mcda]` — always resolvable, never a hard failure.

Each Method Module registers a capability descriptor:

```python
class MethodModule(Protocol):
    id: str
    role: Literal["gate", "scorer", "stress", "allocator"]
    required_inputs: list[str]     # evidence/criterion keys it needs
    produces: list[str]            # keys it writes back (scores, flags, adjusted weights)
    def run(self, ctx: DecisionContext) -> MethodResult: ...
```

The orchestrator's job is reduced to: resolve pack → for each stage, check `required_inputs` are satisfiable (else surface as missing evidence, do not fabricate) → run `module.run(ctx)` → merge `MethodResult` into `DecisionContext` → proceed. The orchestrator has zero knowledge of what "TCO" or "MCDA" mean; it only knows the `MethodModule` contract. New methods are added by writing a new module and registering it — the router, the orchestrator, and every existing Decision Type are untouched.

*(V10 reality check: the current orchestrator already has a fixed roster of ~18 hardcoded "agents" — `evidence, risk, policy, legal, financial, strategy, stakeholder, timeline, cybersecurity, architecture, cloud, procurement, project_management, data_governance, compliance, business_continuity, operations, hr` — selected via a `selected_agents`/`skipped_agents` list per case. This is structurally the same anti-pattern as a sector-specific engine, just implemented as an agent list instead of a class hierarchy. See Section R — this is the single most important thing V11 must refactor, not merely wrap.)*

---

## G. Criteria Intelligence & Provenance

Every `Criterion` row carries:

| Field | Notes |
|---|---|
| `origin` | Enum: `POLICY, REGULATION, PLAYBOOK, HISTORICAL, USER_OBJECTIVE, USER_CUSTOM, AI_SUGGESTED` — non-nullable |
| `source_ref` | Pointer to the policy doc / regulation clause / historical decision id / playbook version that produced it |
| `rationale` | Free text, "why this criterion applies here" |
| `mandatory` | bool |
| `weight` | float, nullable until resolved |
| `version` | int, incremented on edit |
| `confidence` | float 0–1, required when `origin=AI_SUGGESTED`, meaningless otherwise |
| `status` | `PROPOSED, CONFIRMED, REJECTED, SUPERSEDED` |
| `user_override` | bool |
| `override_reason` | required if `user_override=true` |

**Hard rule:** a criterion with `origin=AI_SUGGESTED` is created with `status=PROPOSED` and *cannot* contribute to a live score until a human moves it to `CONFIRMED`. This is a database constraint (a check or trigger), not a UI convention, so no future code path can accidentally auto-confirm it.

The "authorized user can add/change criteria or weights as a controlled exception" capability is **not built as a UI in the MVP**, but the schema above already supports it completely: an exception is just a `Criterion` row with `origin=USER_CUSTOM` or `user_override=true`, `override_reason` filled, produced by whatever future workflow. No schema migration will be needed to add that workflow later.

---

## H. Playbook Architecture

```yaml
Playbook:
  id, name, version
  context_match:            # a filter, supports wildcards per dimension
    organization_type: government
    industry: "*"            # wildcard: applies across industries
    functional_domain: it
    jurisdiction: saudi_arabia
  decision_types: [sourcing_vendor_decision]
  required_evidence: [requirement, quotation, current_contracts, budget_confirmation, procurement_route, technical_compatibility]
  mandatory_gates: [approved_procurement_route, budget_availability, vendor_eligibility]
  seed_criteria: [...]        # Criterion rows with origin=PLAYBOOK
  method_pack_override: enterprise_software_procurement_default
  approval_expectations: {ready_for_approval_role: executive, self_approval_blocked: true}
  outcome_measures: [cost_variance, delivery_on_time, satisfaction_score]
```

**Overlays, not monoliths.** A single decision may match *multiple* playbooks simultaneously — e.g. `Government Procurement (base)` + `Cybersecurity Overlay (triggered by functional_domain=IT/Cybersecurity)` + `Internal Budget Policy (org-specific)`. Playbook resolution finds **all** matching records for the `ContextProfile × Decision Type` pair and **merges** their required evidence, gates, and seed criteria (union of requirements, with conflicts resolved by playbook priority order). This avoids the combinatorial explosion of needing one playbook per exact sector×domain×jurisdiction combination — the brief's own example (4 overlays stacking on one decision) is the normal case, not a special one.

The core engine calls one function — `resolve_playbooks(context, decision_type) -> list[Playbook]` — and never needs to know how many there are or what triggered each one.

---

## I. Evidence Acquisition Architecture

For every declared Evidence Need (from Decision Type template + merged Playbooks), resolution walks a fixed priority order and **stops at the first source that returns a fresh, trusted answer**:

1. Evidence already attached to the current decision
2. Organization Knowledge Repository (documents, prior uploads)
3. Previous Decision Memory (see Section J — surfaced, never auto-applied)
4. Connected enterprise systems (deferred to post-MVP, see Section P)
5. Approved external sources (deferred to post-MVP)
6. Ask the user

If nothing resolves, the Evidence Need's status is `UNKNOWN` — visible in the UI as a gap, never silently filled. Every resolved `EvidenceItem` carries `source, timestamp, freshness_policy, trust_level (A–D, reused from V10), provenance, associated_to (criterion/option/gate id), status`. Freshness is enforced actively: a pricing evidence item with `freshness_policy=90d` that ages past that window flips to `status=stale` and is re-surfaced as a gap, not silently trusted forever.

Decision Memory hits are explicitly evidence *inputs to consider*, carrying their own trust/freshness like any other source — never a shortcut that bypasses the pipeline.

---

## J. Decision Memory Architecture

Every completed `DecisionInstance` is retained in full: context, decision type, options, criteria (with provenance), method pack used, evidence set, gates, scores, recommendation, confidence, human decision + override reason, approvers, actions, expected vs. actual outcome, lessons learned, full version history, timestamps.

**V11 MVP retrieval mechanism is metadata/keyword search — not semantic/embedding search** (that stays deferred, Section P). Retrieval matches on Context dimensions + Decision Type + tags + free-text keyword overlap with the description. This is a deliberate scope cut, not a placeholder for "real" retrieval to sneak in unannounced later.

Four rules govern how retrieved history may be used, and they are enforced structurally, not left to UI convention:

1. **Context/evidence only.** A retrieved historical decision is surfaced as a **read-only reference card** in a side panel. It is data the human analyst *may* consider — it is never wired into the Method Router, the Scorer stage, or the Recommendation composer as an input.
2. **Never automatically affects scores or recommendations.** There is no code path from "Decision Memory search result" to "Criterion.weight" or "Recommendation.confidence" that doesn't pass through an explicit human action first. Pulling a specific fact in creates a brand-new `EvidenceItem` with `source=historical_decision` and its own trust/freshness evaluation like any other evidence source (Section I) — it does not inherit authority from having "worked before."
3. **Every retrieved hit always carries three signals, non-optional:** `relevance_score` (how well it matches context/type/keywords), `freshness` (age since that decision closed), and `context_changed_since` (a flag/summary if the org's policy, pricing, or regulatory context has changed since — e.g. "procurement policy updated 2026-06", "vendor pricing likely stale"). A reference card cannot render without these three fields populated; there is no "unrated" retrieval result.
4. **Historical decisions are supporting context, never automatic determinants** — the brief's own constraint, restated here as the test any future Decision Memory feature must pass before shipping.

This keeps Decision Memory valuable (organizational learning, consistency checking, "have we seen this before?") without letting it become the exact kind of silent-bias engine the brief explicitly warned against.

---

## K. Human Decision / Governance Model

`Recommendation` (engine output) and `HumanDecision` (human action) are separate tables:

```yaml
Recommendation:
  id, decision_instance_id, analysis_run_id
  recommended_option, confidence, rationale_summary
  generated_at
  immutable: true            # never edited in place; a re-run produces a new Recommendation row

HumanDecision:
  id, decision_instance_id, recommendation_id (nullable if fully overridden)
  action: APPROVE | REJECT | OVERRIDE
  chosen_option
  rationale                  # required if action != the recommended option
  decided_by, decided_at
```

This reuses and generalizes V10's `DecisionApproval` + self-approval-guard pattern (an approver may never be the case's own creator) and its `override_history` concept — both already proven in Phase 1B and directly reusable (Section R).

---

## L. Core V11 Data Model (entity summary)

```
Organization ── ContextProfile (1:1, snapshot per DecisionInstance)
DecisionFamily (9 rows: 1–8 content + 9 Custom/Unclassified; near-static, Section C)
DecisionTypeCatalogEntry (FK → DecisionFamily; grows over time incl. via promotion, Section C.1)
  status: CONFIRMED | CUSTOM_TEMPORARY
MethodModule (registry) ── MethodPack (ordered MethodModule refs + params)
Playbook (context_match + templates + source_type: ORG_POLICY|REGULATION|INDUSTRY_STANDARD|INTERNAL), many-to-many with DecisionInstance via resolution
DecisionInstance
  ├─ Option[]
  ├─ Criterion[]            (origin, provenance fields — Section G)
  ├─ EvidenceItem[]          (source, trust, freshness, association — Section I)
  ├─ Gate[]                  (definition + evaluation result)
  ├─ AnalysisRun[]           (one per method-pack execution; inputs/outputs snapshot)
  ├─ Recommendation[]        (immutable, one per AnalysisRun)
  ├─ HumanDecision[]
  ├─ Action[]                (post-decision tasks — reuse V10 DecisionAction)
  └─ Outcome                 (reuse/extend V10 outcome_contracts_v10)
DecisionMemoryIndex (searchable summary + embedding ref, one per completed DecisionInstance)
```

This is additive to V10's schema, not a replacement — `Criterion`, `EvidenceItem` (⊃ `KnowledgeSource`), `Action`, `Outcome` map onto existing V10 tables with new columns (mainly the provenance fields in Section G, which V10's `ScoringCriterion` schema currently lacks entirely).

---

## M. UX Architecture

**Principle:** complexity in the engine, simplicity in the experience — enforced as a literal five-step default path regardless of how much configuration exists underneath:

```
Describe → Complete Evidence → Review → Decide → Follow-up
```

**Smart Intake:** one free-text box (as in the brief's Broadcom example). The backend classifies `ContextProfile` (defaults from the org's own profile, rarely re-asked), `DecisionType`, candidate `Option`s, resolves `Playbook`(s) and `MethodPack`, and pre-populates evidence needs — all before the user sees a single settings screen.

**Single Decision Workspace**, progressive disclosure:
- Always visible: description, status, options.
- Revealed when ready: Evidence tab (shows resolved + missing, never blocks on missing — surfaces it), Criteria tab (with an inline **"Why this criterion?"** affordance that renders the `origin`/`rationale`/`source_ref` fields directly — explainability is a UI *view* of data that already has to exist, not separate work), Analysis/Recommendation tab with **"Why this recommendation?"** rendering the `AnalysisRun` trace, Approval tab.
- Missing evidence and conditional recommendations ("recommended *if* X evidence confirms Y") are shown as explicit, visually distinct states — never hidden and never silently resolved to a guess.
- **Advanced/Expert mode** (opt-in): Method Pack override, manual weight editing, criteria exception entry. Off by default; the MVP ships only weight editing behind this toggle (Section O).
- Approve/Reject/Override always requires the acting user's rationale when they deviate from the recommendation; self-approval is blocked at the same layer V10 already proved out.
- Outcome follow-up is scheduled automatically from the decision's own `outcome_measures`/review cadence, not a separate manual step to remember.

---

## N. The 12 Validation Scenarios

| # | Case | Family | Context (Org/Industry/Domain/Jurisdiction) | Method Pack | Key Criteria Sources | Key Evidence Needs | Gates | Recommendation Shape | Human Decision | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Broadcom: national platform vs. existing licensing project | 1. Sourcing & Vendor | Gov / Higher Ed / IT / KSA | gate + TCO + MCDA | Playbook, Policy | Current contract terms, platform pricing, compatibility | Procurement route eligibility, budget | Ranked 2 options + cost delta | Approve/override by exec, not the requester | Cost variance vs. plan |
| 2 | AWS vs Azure vs Private vs Hybrid | 1. Sourcing & Vendor | any / Technology / any | gate + TCO + MCDA + risk + scenario | Playbook, user objectives | Workload profile, pricing, compliance certs | Security clearance, data residency | Ranked 4 options with sensitivity notes | Approve | SLA/cost tracking |
| 3 | MDR provider selection | 1. Sourcing & Vendor | any / Cybersecurity / any | gate + MCDA + risk | Policy (NCA-type controls), playbook | Vendor certs, SOC reports, references | Security clearance | Ranked options | Approve | Incident response KPIs |
| 4 | Tender award | 1. Sourcing & Vendor | Gov / any / Procurement / KSA | gate + MCDA + TCO | Regulation, playbook | Bid documents, technical compliance | Government procurement law compliance | Single award recommendation | Approve (dual control) | Delivery/contract compliance |
| 5 | Allocate limited budget across 100 projects | 2. Investment & Portfolio | any / any / Strategy / any | MCDA + scenario + **allocator** | User objectives, historical | Project scores, budgets requested | Total budget constraint | Ranked/funded list under constraint | Approve funded set | Portfolio ROI |
| 6 | Build vs Buy | 1. Sourcing & Vendor | any / Technology / any | gate + TCO + MCDA + risk | Playbook, user objectives | Internal capability assessment, vendor TCO | Budget, capability | 2–3 option comparison | Approve | Delivery timeline actual vs. planned |
| 7 | Contract renewal | 1. Sourcing & Vendor | any / any / Procurement / any | gate + TCO + MCDA | Historical (prior contract), policy | Performance history, renewed pricing | Budget, vendor eligibility | Renew / re-tender / exit | Approve | Renewed-term performance |
| 8 | Risk exception / temporary waiver | 4. Risk, Compliance & Exception | any / any / Compliance / any | policy gate + risk | Regulation, policy | Risk assessment, compensating controls | Policy gate, **expiry gate** | Approve/reject with expiry date | Approve with mandatory review date | Re-review at expiry |
| 9 | Site / location selection | 5. Location & Asset | any / any / Facilities / any | gate + MCDA | Playbook, user objectives | Site options, cost/access data | Zoning/eligibility | Ranked sites | Approve | Occupancy/cost actuals |
| 10 | Investment Go/No-Go | 2. Investment & Portfolio | any / any / Strategy or Finance / any | gate (single) + financial + risk | User objectives, policy | Financial case, risk assessment | Funding threshold gate | Binary go/no-go with rationale | Approve/reject | ROI realized vs. projected |
| 11 | Outsource vs Internal | 1. Sourcing & Vendor | any / Operations / any | gate + TCO + MCDA + risk | Playbook, user objectives | Internal cost baseline, vendor proposals | Budget, headcount policy | 2-option comparison | Approve | Cost & quality tracking |
| 12 | Replace/Modernize existing platform | 3. Modernization & Replacement | any / Technology / any | gate + TCO + MCDA + risk + scenario | Historical (current platform record), playbook | Current-state assessment, migration cost, vendor options | Budget, compatibility, migration risk gate | Replace-plan with sunset date | Approve | Migration success + decommission confirmed |

**Result:** all 12 cases resolve through the same `DecisionInstance` schema, the same Method Router, and only 5 of the 9 families (1, 2, 3, 4, 5). No case required a new code path — only different Context tags, Playbook matches, and Method Pack composition. This is the concrete evidence the architecture holds.

### N.1 Explicit verification: zero sector/customer-specific code across the 12 cases

Walking the table above column by column against the orchestrator: the only things that differ between case 1 (Saudi Government higher-education software procurement) and case 2 (any organization's cloud platform choice) are **data** — the `ContextProfile` row, which `Playbook`(s) match it, and which optional Method Modules a resolved Method Pack includes. In every case:

- The same `DecisionInstance` table stores the case.
- The same `MethodRouter.resolve()` function runs, with no `if context.organization_type == "government"` (or equivalent) anywhere in it — only `resolve_playbooks(context, decision_type)` and a Method Pack lookup, both pure data queries.
- The same `Criterion`, `EvidenceItem`, `Gate`, `AnalysisRun`, `Recommendation`, `HumanDecision` tables and the same orchestration code populate and consume them.
- Case-specific behavior (Saudi procurement law gate, NCA cybersecurity evidence requirement, budget-constrained allocation) comes entirely from which `Playbook` rows matched and which `MethodPackStage` rows a Method Pack template contains — never from a code branch keyed on a Context value (the review rule from Section Q1).

No case in the table required inventing a new table, a new orchestrator function, or a new conditional. That is the falsifiable claim; Section N.2 stress-tests it against something *not* in the catalog at all.

### N.2 Architecture test: a 13th, deliberately uncataloged decision

**Case 13 (not in the Decision Type catalog, not obviously in any single Family):** *"Should we co-sponsor a joint industry R&D consortium with two competitor organizations to jointly fund a shared lab, sharing costs and IP under a multi-party agreement?"*

This is a genuine stress test: it has the funding shape of Family 2 (Investment & Portfolio), the ambiguity/direction-setting shape of Family 7 (Strategic & Commercial), and inter-organizational legal/governance structuring that none of the 8 content families model well (multi-party IP-sharing terms, antitrust/competitor-collaboration considerations).

**Walkthrough using only Section C.1's existing mechanism — no core code changes:**

1. **Classification runs.** The classifier scores Family 2 and Family 7 near-equally, both below the confidence threshold for an auto-assign. No Family is force-picked.
2. **Minimum clarification is asked:** *"Is the immediate decision primarily about committing funding, or about the legal/governance structure of the partnership itself?"* — one question, not a full re-intake.
3. Say the answer is "both, they're linked; we can't decide funding without the governance structure being viable." The system proceeds as **Family 9 — Custom/Unclassified**, creating a new `DecisionTypeCatalogEntry` row: `canonical_name: adhoc_consortium_cosponsorship`, `status: CUSTOM_TEMPORARY`, `family_id: custom_unclassified`.
4. **A minimal Method Pack is synthesized**, not templated: `[gate: legal/antitrust clearance (from the user's stated hard constraint), scorer: weighted_mcda seeded only from criteria the user explicitly states as objectives (`origin=USER_OBJECTIVE`) — e.g. cost-sharing fairness, IP protection, strategic value]`. No Playbook is assumed to exist, and none is fabricated.
5. **Evidence needs are derived generically** from what the user says they need to confirm (draft consortium agreement, cost-sharing terms, legal opinion on antitrust exposure) rather than pulled from a pre-built template.
6. **The rest of the pipeline is unchanged:** the same orchestrator runs the synthesized pack, the same `AnalysisRun` → `Recommendation` → `HumanDecision` flow applies, the same provenance rules apply to every criterion, the same Decision Memory record is retained at the end.
7. **Promotion, if it recurs:** if a similar consortium/co-sponsorship decision comes up again, a human (not an automatic counter) can promote `adhoc_consortium_cosponsorship` to `status=CONFIRMED` and assign it a permanent Family — most plausibly Family 7, or, only if a person deliberately judges that inter-organizational-governance decisions are common and distinct enough to deserve it, a new 10th content family. That judgment call is explicitly human, on purpose (Section C.1 step 5).

**What this demonstrates:** the only artifacts created to handle Case 13 were *rows* (`DecisionTypeCatalogEntry`, `MethodPack`, `MethodPackStage`, `Criterion`) — zero new tables, zero new orchestrator code, zero new Method Router logic. That is the concrete, falsifiable proof behind the "schema supports all families without a future core-schema redesign" claim, tested against a case that wasn't even designed into the original 12.

---

## O. V11 MVP Scope

**Schema future-proofing constraint (applies to everything below): the registry, database schema, Method Module contracts, and Playbook model support all 9 families (Section C) from Phase 0 onward. "MVP implements only Families 1–4" is a content/activation decision — which `DecisionFamily` rows have seeded `DecisionTypeCatalogEntry` and `Playbook` content — never a schema limitation. Activating Family 5 later requires zero migrations, per Section N.2's test.**

- **Engine:** orchestrator + Method Router + MethodModule registry (Section F), fully generic, no family-specific code.
- **Families implemented with seeded content:** 1 (Sourcing & Vendor), 2 (Investment & Portfolio), 3 (Modernization & Replacement), 4 (Risk/Compliance/Exception) — covers 11 of 12 validation cases directly, proves the pattern for the rest. Family 9 (Custom/Unclassified) is active from day one by necessity (Section C.1) — it is the fallback, not an optional extra. Families 5–8 exist as empty `DecisionFamily` rows, ready for content, not implemented in MVP.
- **Methods active:** Gate Evaluation, Weighted MCDA, Financial (TCO/ROI, basic), Risk Scoring, Scenario Analysis (simple, not full Monte Carlo). AHP and true Portfolio Optimization (LP/MIP) deferred (Section P) — Family 2's Allocator stage ships as `basic_constrained_prioritization` (ranked-greedy under a hard budget cap), explicitly labeled as such and never presented as optimization.
- **Context:** all 5 dimensions modeled; content seeded for Qarar's actual current base (Saudi/Government-heavy), extensible without schema change for others.
- **Playbooks:** CRUD + resolution + overlay-merge logic; no marketplace, no community sharing.
- **Criteria provenance:** fully modeled end-to-end and enforced at the schema level (Section G); the *exception-override workflow UI* is not built, only its data model.
- **Evidence Acquisition:** tiers 1–3 active (current decision, org knowledge repository, decision memory-as-reference); tiers 4–5 (connected systems, approved external sources) deferred.
- **Decision Memory:** full storage; retrieval via tag + keyword search. Semantic/embedding similarity search deferred.
- **UX:** Smart Intake, Single Workspace, explainability panels, Advanced mode limited to weight editing.

## P. Explicitly Deferred

- Hundreds of sector-specific playbook templates (start with the handful the validation set actually needs).
- Dozens of enterprise connectors.
- Full Palantir-style ontology/action-graph.
- Aera-style autonomous/fully-automated decisioning (Qarar recommends; humans decide — Section K is structural, not a phase-1 aspiration to relax later without a deliberate governance decision).
- Full constrained-optimization/LP-MIP solver for portfolio allocation (ship the simple heuristic first, swap the module later — this is exactly what the MethodModule contract is for).
- AHP/pairwise comparison UI.
- Semantic decision-memory retrieval.
- Criteria exception-override UX (data model ready, no UI).
- Marketplace/community playbooks.
- Any code path that special-cases a customer, sector, or decision type by name.

## Q. Risks / Anti-Patterns to Watch

1. **Family creep by another name.** Someone adds a `GovernmentPlaybookEngine` class instead of a `GovernmentDecisionEngine` — same violation, different word. Mitigate with a review rule: no source file may contain a conditional branch keyed on a Context dimension's *value* (branching on the presence/absence of a resolved Playbook/MethodPack is fine; branching on `if industry == "government"` is not).
2. **Method Pack as a dumping ground.** Packs must stay declarative data; if a "special case" can't be expressed as pack composition, that's a signal a new Method Module role is needed, not an if/else in the orchestrator.
3. **Provenance modeled but not surfaced.** If "Why this criterion?" isn't in the MVP UI, the provenance fields become dead weight and organizations won't trust the AI-suggested criteria. This is called out as a hard MVP requirement (Section O), not optional polish.
4. **Decision Memory bias.** The single most explicit anti-requirement in the brief. Mitigated structurally (Section J): historical hits are read-only reference cards requiring an explicit pull-in action, never auto-merged.
5. **Playbook combinatorial explosion.** Prevented by the overlay-merge model (Section H) instead of one playbook per exact context combination.
6. **Over-fitting to the current customer profile.** Qarar's real current base skews Saudi/Government. It's tempting to bake KSA procurement law assumptions into engine code "just this once." Every such assumption must live in Playbook/Regulation-overlay data, full stop — this is the same discipline as principle #1, applied to the current, not a hypothetical, sector.

## R. Migration / Reuse Strategy from V10

**Reuse directly** (proven in Phase 1B, no rework needed):
- `WorkspaceUser` / `Project` / `ProjectMember` tenancy + RBAC model, including the project-membership visibility rule and the self-approval guard.
- Notifications system (bilingual, event-driven).
- Object storage abstraction (`LocalObjectStorage`/`S3ObjectStorage`) as the backing store for `EvidenceItem`'s "current decision" and "org knowledge repository" tiers.
- `DecisionApproval` + override-history pattern → generalizes directly into `HumanDecision` (Section K).
- `outcome_contracts_v10` / `outcome_measurements_v10` → foundation for `Outcome` (Section L).
- Audit event logging pattern.

**Wrap → Migrate → Verify → Retire** (not a rewrite): the current `orchestrator.py`/`registry.py` fixed 18-entry `SPECIALISTS` roster (`evidence, policy, legal, risk, financial, strategy, stakeholder, timeline, cybersecurity, architecture, cloud, procurement, project_management, data_governance, compliance, business_continuity, operations, hr`), keyword-selected per case via `planner.py`, is real, live, and currently working — it is **not deleted or rewritten wholesale**. It carries genuine domain knowledge (prompt content, keyword-to-relevance mappings) that took real effort to build and is not being thrown away. The migration is four explicit, independently-shippable steps:

1. **WRAP.** Each of the 18 existing specialists gets a thin `MethodModule` (or Evidence-relevance-filter) adapter written around its *existing* implementation — no internal logic changes. The adapter's `required_inputs`/`produces` contract is inferred from what the specialist already reads and writes. At this point the new registry can list all 18 wrapped specialists, but nothing about their behavior has changed.
2. **MIGRATE.** New decision instances (starting with Family 1, per the phased plan in Section S) are routed through the new Method Router, which resolves a Method Pack made of *wrapped* specialists exactly as `planner.py`'s keyword logic would have selected them today. The old direct call path and the new routed path run side by side, gated by a feature flag, on live traffic.
3. **VERIFY.** Outputs from the old path and the new (wrapped) path are compared on the same cases for an agreed period/volume. Only once parity is demonstrated — not assumed — does the flag flip to make the new path the default for that family.
4. **RETIRE.** Only after a family has run on the new path in production for a confidence period does the *old, unwrapped* direct call path for that family's specialists get deleted. The specialist's *logic* (now living inside its `MethodModule` adapter) is not deleted — only the old bypass route to it is.

This means, at any point in the migration, both paths are real, both are inspectable, and rollback is a feature-flag flip, not a revert of a rewrite. Specialists that turn out to be pure domain-relevance filters rather than scorers (e.g., "only relevant when `functional_domain=IT`") are, over time, dissolved into Evidence Need + Playbook definitions instead of remaining Method Modules — but that reclassification happens per-specialist, during its own MIGRATE step, not as a blanket up-front redesign.

**Also reuse/extend directly:**
- `ScoringCriterion` schema (`key, name, weight, scale, gate` — no provenance fields today) is the right shape to *extend*, not replace, with the Section G fields.
- `mock_engine.py` stays as the offline/dev fallback path but should not be treated as a template for how real Method Modules are structured.

**Do not carry forward:**
- Any pattern of sharing one Postgres database or one storage bucket across environments that are supposed to be isolated (already identified and fixed as a Phase 1B finding — a process lesson, not code, but worth keeping in mind for V11's own environment setup).
- Hardcoded default model/provider strings as a substitute for real config validation.
- The "single fixed agent list" as an extensibility mechanism for anything, anywhere.

## S. Recommended Implementation Phases

- **Phase 0 — Foundation schema, all 9 families representable (additive only, V10 unaffected):** `DecisionFamily` (seeded with all 9, including Custom/Unclassified), `DecisionTypeCatalogEntry`, `ContextProfile`, `MethodModule` registry, `MethodPack`, `Playbook` (including `source_type=REGULATION` discriminator). Families 5–8 get real `DecisionFamily` rows and can accept `DecisionTypeCatalogEntry` rows from day one — they simply have none seeded yet in the MVP content pass. This is what makes Constraint 1 ("no future core-schema redesign") true by construction rather than by promise: activating Family 5 later is a content/seeding exercise, not a migration. No orchestration change yet, no UI change yet.
- **Phase 1 — WRAP:** thin `MethodModule` adapters written around all 18 existing V10 specialists (Section R step 1). No behavior change. New registry is queryable but nothing routes through it yet.
- **Phase 2 — MIGRATE + VERIFY, Family 1 only:** Method Router + new orchestration path built consuming the Phase 0 schema and Phase 1 adapters; Family 1 (Sourcing & Vendor — V10's actual current use case) routed through it behind a feature flag, run side-by-side against the old path, outputs compared (Section R steps 2–3). V10's existing orchestrator keeps serving live traffic throughout.
- **Phase 3 — RETIRE Family 1's old path; MIGRATE Families 2–4:** once Family 1 parity is confirmed, its old bypass path is deleted (specialist logic itself is not). Families 2, 3, 4 go through their own WRAP→MIGRATE→VERIFY cycles (much faster than Family 1's, since the adapter/registry work from Phase 1 is already done).
- **Phase 4 — Method Library breadth + Evidence pipeline + Decision Memory:** Financial, Risk, Scenario modules; `basic_constrained_prioritization` Allocator; Evidence Acquisition tiers 1–3; Smart Intake classifier with Custom/Unclassified fallback (Section C.1); Decision Memory storage + metadata/keyword retrieval with the four rules in Section J enforced from day one.
- **Phase 5 (explicitly post-MVP):** True Portfolio Optimization (LP/MIP or equivalent proven solver) as a drop-in replacement for `basic_constrained_prioritization`; AHP; enterprise connectors; semantic retrieval; criteria exception-override UX; **seeding** Decision Types into Families 5–8 (the schema already supports them from Phase 0 — this phase is content, not architecture).

Each phase ships independently deployable and independently reversible; V10's orchestrator is not deleted until each family's own parity is proven live, per the WRAP→MIGRATE→VERIFY→RETIRE discipline in Section R.

---

## Benchmark Notes (what's proven elsewhere, what Qarar should/shouldn't copy)

| System | Proven pattern worth adopting | What Qarar should explicitly not build yet | Where Qarar can stay simpler |
|---|---|---|---|
| **[Cloverpop](https://www.cloverpop.com/decision-intelligence-platform)** — zero-code decision playbooks + a decision "system of record" that captures who/what/why and compares outcomes to expectations. ([playbooks detail](https://www.cloverpop.com/resources/cloverpops-decision-playbooks-are-a-game-changer)) | The playbook-as-data + system-of-record pattern is almost exactly Sections H and J. Validates the approach directly. | Their "D-Sight agentic engine" auto-orchestrating multi-agent async input — Qarar's MVP keeps a simpler synchronous analysis run. | No need to build async multi-stakeholder orchestration in V11 MVP; single-session analysis is enough for the validation set. |
| **[Decision Lens](https://www.decisionlens.com/platform/overview)** — government portfolio prioritization at Pentagon/agency scale, AI-scenario-based budget tradeoffs. ([overview](https://decisionlens.com/solutions/industry/government-resource-planning)) | Confirms Family 2 (Investment & Portfolio) with an Allocator stage is a real, high-value, proven pattern — not a hypothetical. | Their "thousands of what-if scenarios" full optimization scale — that's a Phase 4 solver investment, not MVP. | MVP ships `basic_constrained_prioritization` (ranked-greedy, explicitly labeled as such); upgrade path to a real LP/MIP solver is a MethodModule swap, not a rewrite. |
| **[Ivalua](https://www.ivalua.com/technology/procurement-platform/)** — unified source-to-pay data model, configured via no-code "Design Mode" rather than custom code per customer. | Directly validates principle #8 (playbooks/config, not code, per customer) at production enterprise scale. | Full source-to-pay suite (invoicing, payments, supplier portals) — out of scope for a decision-intelligence product. | Qarar doesn't need to become a procurement suite; it needs to be the decision layer that could sit *above* a system like Ivalua. |
| **[SAP Ariba Guided Buying](https://help.sap.com/docs/buying-invoicing/guided-buying-administration/what-is-guided-buying)** — policy-driven approval routing reusing the same business rules across entry points. | Validates that approval/governance rules (Section K) should be declarative and reusable across however many ways a decision enters the system — not hardcoded per form. | Deep ERP integration (SAP S/4HANA request processing) — a Phase 4 connector, not core. | — |
| **[Aera Decision Cloud](https://www.aeratechnology.com/cognitive-operating-system)** — "Cognitive Operating System" with pluggable "Skills" and multi-engine orchestration toward autonomous decisions. | The pluggable-module-registry pattern (their "Skills") directly parallels the MethodModule registry (Section F) — validates registration-based extensibility at scale. | Their explicit trajectory toward *automated* (not just augmented) decisions — Qarar's Section K keeps human decision structurally separate; do not blur this line chasing feature parity. | Qarar doesn't need a full "cognitive OS" — a decision engine with a clean module contract captures the useful part of the pattern. |
| **[Palantir Ontology](https://www.palantir.com/docs/foundry/ontology/overview)** — models decisions as data + logic + action + security/governance unified in one graph, with Action types enforcing validation/audit regardless of entry point. ([ontology system](https://www.palantir.com/docs/foundry/architecture-center/ontology-system)) | The "Action type enforces validation/audit no matter which application submits it" principle directly validates keeping Gate/HumanDecision logic centralized in the engine rather than duplicated per UI entry point. | The full enterprise ontology graph connecting arbitrary real-world object types — a multi-year platform investment, explicitly out of scope (Section P: "full Palantir-style ontology"). | Qarar's `DecisionInstance`-centric model is a deliberately narrower slice: decisions and their evidence/criteria, not a general-purpose enterprise object graph. |

---

## Final Verdict (revised)

**V11 ARCHITECTURE VERDICT: SOUND**
(the two corrections from the original review — family/domain/method conflation, Section 0 — plus the eight revision constraints from this pass are now applied throughout; see the changelog at the end of this document)

**CORE ENTITIES:** `Organization`, `ContextProfile`, `DecisionFamily` (9 rows), `DecisionTypeCatalogEntry` (FK→Family, extensible, promotable from Custom), `MethodModule` (registry), `MethodPack`/`MethodPackStage`, `Playbook` (incl. `source_type=REGULATION` for Regulatory Overlay), `DecisionInstance`, `Option`, `Criterion` (full provenance), `EvidenceItem`, `Gate`, `AnalysisRun`, `Recommendation` (immutable), `HumanDecision`, `Action`, `Outcome`, `DecisionMemoryIndex`.

**DECISION FAMILIES:** 8 content families (Sourcing & Vendor; Investment & Portfolio; Modernization & Replacement; Risk/Compliance/Exception; Location & Asset; Organizational & Workforce; Strategic & Commercial; Program/Project) **+ 1 structural fallback** (Custom/Unclassified, Section C.1) — all 9 exist as real schema rows from Phase 0.

**MVP FAMILIES:** 1–4 (covers 11/12 validation cases) **+ 9 active by necessity** (the fallback is not optional). 5–8 are schema-ready, content-empty until seeded (Section O, S Phase 5).

**METHODS IN MVP:** Gate Evaluation, Weighted MCDA, basic Financial (TCO/ROI), Risk Scoring, simple Scenario Analysis, `basic_constrained_prioritization` (ranked-greedy under budget cap — explicitly not called optimization).

**DEFERRED METHODS:** AHP/pairwise, true Portfolio Optimization (LP/MIP or equivalent proven solver, a drop-in Allocator swap when introduced), full Monte Carlo scenario analysis.

**V10 MIGRATION STRATEGY:** WRAP → MIGRATE → VERIFY → RETIRE (Section R). The 18-entry `SPECIALISTS` roster is wrapped in `MethodModule` adapters with no logic changes, routed side-by-side with the old path per family behind a feature flag, verified for parity on live traffic, and only then is the *old bypass path* (not the specialist logic) retired — per family, not all at once.

**CUSTOM/UNCLASSIFIED TEST:** Case 13 (multi-party industry consortium co-sponsorship with competitors) — resolved via low-confidence classification → one clarifying question → synthesized temporary Decision Type + ad hoc Method Pack → same orchestrator/Recommendation/HumanDecision/Decision Memory pipeline as any catalog decision → human-gated promotion path if it recurs. Zero new tables, zero new orchestrator code (Section N.2).

**SCHEMA FUTURE-PROOF: YES** — verified by construction (Phase 0 seeds all 9 `DecisionFamily` rows; activating Families 5–8 is a content/Playbook-seeding exercise, not a migration) and by the N.2 stress test against a scenario designed to not fit the existing catalog.

**READY TO IMPLEMENT: NO** — this revision is ready for your sign-off; implementation starts at Phase 0 only after that.

---

### Revision changelog (this pass)

1. Constraint 1 — registry/schema/method-contracts/playbook model now explicitly support all 9 families from Phase 0; MVP scope narrowed to content-activation language, not schema scope (Sections C, L, O, S).
2. Constraint 2 — allocator renamed `basic_constrained_prioritization` everywhere, explicitly distinguished from deferred true Portfolio Optimization (Sections E, O, P, S, benchmark table, verdict).
3. Constraint 3 — Decision Memory rules made structural and enumerated (metadata/keyword only in MVP; context/evidence-only; never auto-affects scores; relevance/freshness/context-change signals mandatory on every hit) (Section J).
4. Constraint 4 — V10 migration reframed as WRAP→MIGRATE→VERIFY→RETIRE, four explicit steps, nothing deleted until parity is proven per family (Section R, S).
5. Constraint 5 — added Family 9 / Custom-Unclassified as a first-class fallback with a defined classification→clarification→synthesis→promotion flow (Section C.1).
6. Constraint 6 — added an explicit 8-concept glossary tying each concept to its owning table so none of them can collapse into another (Section 0.3).
7. Constraint 7 — added an explicit walkthrough verifying zero sector/customer-specific branching across the 12 validation cases (Section N.1).
8. Constraint 8 — added a 13th, deliberately uncataloged scenario and walked it through the Custom/Unclassified mechanism end to end (Section N.2).
