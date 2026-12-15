/**
 * Case Truth Validator.
 * Static checks (references, bilingual completeness, timeline consistency) plus
 * a solvability proof: an idealised detective is simulated to a fixpoint and we
 * verify that every evidence item, secret, contradiction and proof group is
 * reachable. Used by tests, the CLI (npm run validate:case) and the Case
 * Generation Engine to reject invalid generated cases.
 */
import { createGame, holds, tick } from "./game";
import { buildIndex } from "./registry";
import type { CaseDefinition, Condition, DialogueLine, GameState } from "./types";

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: Record<string, number>;
}

function walkL(obj: unknown, path: string, errors: string[]) {
  if (!obj || typeof obj !== "object") return;
  const o = obj as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 2 && "en" in o && "ar" in o && typeof o.en === "string" && typeof o.ar === "string") {
    if (!o.en.trim()) errors.push(`Missing English text at ${path}`);
    if (!o.ar.trim()) errors.push(`Missing Arabic text at ${path}`);
    if (o.ar.trim() && !/[؀-ۿ]/.test(o.ar)) errors.push(`Arabic text has no Arabic script at ${path}`);
    return;
  }
  for (const k of keys) walkL(o[k], `${path}.${k}`, errors);
}

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };

export function validateCase(def: CaseDefinition): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const idx = buildIndex(def);
  const charIds = new Set(def.characters.map((c) => c.id));
  const evIds = new Set(def.evidence.map((e) => e.id));
  const claimIds = new Set(def.claims.map((c) => c.id));
  const locIds = new Set(def.locations.map((l) => l.id));
  const topicIds = new Set(def.topics.map((t) => t.id));
  const secretIds = new Set(def.characters.flatMap((c) => c.secrets.map((s) => s.id)));
  const allLines: { line: DialogueLine; owner: string }[] = [];

  walkL(def, def.id, errors);

  const dup = (arr: string[], what: string) => {
    const seen = new Set<string>();
    for (const a of arr) { if (seen.has(a)) errors.push(`Duplicate ${what} id: ${a}`); seen.add(a); }
  };
  dup(def.evidence.map((e) => e.id), "evidence");
  dup(def.claims.map((e) => e.id), "claim");
  dup(def.characters.map((e) => e.id), "character");
  dup(def.locations.map((e) => e.id), "location");
  dup(def.locations.flatMap((l) => l.hotspots.map((h) => h.id)), "hotspot");
  dup([...secretIds], "secret");

  const checkCond = (c: Condition | undefined, where: string) => {
    if (!c) return;
    for (const e of [...(c.evidence ?? []), ...(c.evidenceAny ?? [])]) if (!evIds.has(e)) errors.push(`${where}: unknown evidence ${e}`);
    for (const s of [...(c.secrets ?? []), ...(c.notSecrets ?? [])]) if (!secretIds.has(s)) errors.push(`${where}: unknown secret ${s}`);
    for (const k of c.claims ?? []) if (!claimIds.has(k)) errors.push(`${where}: unknown claim ${k}`);
    for (const v of c.visited ?? []) if (!locIds.has(v)) errors.push(`${where}: unknown location ${v}`);
  };
  const checkLine = (l: DialogueLine, owner: string) => {
    allLines.push({ line: l, owner });
    checkCond(l.requires, `line ${l.id}`);
    for (const c of l.claims ?? []) {
      if (!claimIds.has(c)) errors.push(`line ${l.id}: unknown claim ${c}`);
      else if (idx.claims.get(c)!.by !== owner) errors.push(`line ${l.id}: claim ${c} belongs to ${idx.claims.get(c)!.by}, spoken by ${owner}`);
    }
    for (const e of l.gives ?? []) if (!evIds.has(e)) errors.push(`line ${l.id}: unknown evidence ${e}`);
    for (const x of l.unlocksLocations ?? []) if (!locIds.has(x)) errors.push(`line ${l.id}: unknown location ${x}`);
    for (const x of l.unlocksCharacters ?? []) if (!charIds.has(x)) errors.push(`line ${l.id}: unknown character ${x}`);
  };

  for (const ch of def.characters) {
    checkCond(ch.available, `character ${ch.id}`);
    for (const t of ch.topics) {
      if (!topicIds.has(t.topic)) errors.push(`character ${ch.id}: unknown topic ${t.topic}`);
      for (const l of t.lines) checkLine(l, ch.id);
    }
    for (const r of ch.reactions) {
      if (!evIds.has(r.evidence)) errors.push(`character ${ch.id}: reaction to unknown evidence ${r.evidence}`);
      for (const l of r.lines) checkLine(l, ch.id);
    }
    for (const s of ch.secrets) {
      checkLine(s.confession, ch.id);
      if (!s.unlock.length) errors.push(`secret ${s.id} has no unlock path`);
      for (const p of s.unlock) {
        checkCond(p.requires, `secret ${s.id}`);
        for (const e of p.present ?? []) if (!evIds.has(e)) errors.push(`secret ${s.id}: unknown evidence ${e}`);
        for (const t of p.topics ?? []) if (!topicIds.has(t)) errors.push(`secret ${s.id}: unknown topic ${t}`);
      }
      // AI-safety: the persona must not contain this secret's spoiler terms
      for (const term of [...s.spoilerTerms.en, ...s.spoilerTerms.ar]) {
        if (term && (ch.persona.en.toLowerCase().includes(term.toLowerCase()) || ch.persona.ar.includes(term)))
          errors.push(`persona of ${ch.id} leaks spoiler term "${term}" of ${s.id}`);
      }
    }
    for (const [k, arr] of Object.entries(ch.generic)) {
      if (!arr.length) errors.push(`character ${ch.id}: generic.${k} is empty`);
      for (const l of arr) checkLine(l, ch.id);
    }
    if (ch.role === "suspect" && ch.id !== def.solution.culprit && !ch.secrets.length) warnings.push(`innocent suspect ${ch.id} has no secrets (weak red herring)`);
  }
  dup(allLines.map((l) => l.line.id), "dialogue line");

  for (const loc of def.locations) {
    checkCond(loc.available, `location ${loc.id}`);
    for (const h of loc.hotspots) {
      checkCond(h.requires, `hotspot ${h.id}`);
      for (const e of h.evidence ?? []) if (!evIds.has(e)) errors.push(`hotspot ${h.id}: unknown evidence ${e}`);
    }
  }
  for (const e of def.evidence) {
    if (e.analysis) { checkCond(e.analysis.requires, `analysis ${e.id}`); for (const p of e.analysis.produces ?? []) if (!evIds.has(p)) errors.push(`analysis ${e.id}: unknown product ${p}`); }
    if (e.time && !/^\d{2}:\d{2}$/.test(e.time)) errors.push(`evidence ${e.id}: bad time ${e.time}`);
  }
  for (const c of def.claims) if (!charIds.has(c.by)) errors.push(`claim ${c.id}: unknown character ${c.by}`);
  for (const x of def.contradictions) {
    if (!claimIds.has(x.claim)) errors.push(`contradiction ${x.id}: unknown claim ${x.claim}`);
    else if (idx.claims.get(x.claim)!.truthful) errors.push(`contradiction ${x.id}: contradicts a TRUE claim ${x.claim}`);
    for (const p of x.proof) if (!evIds.has(p) && !claimIds.has(p)) errors.push(`contradiction ${x.id}: unknown proof ${p}`);
  }
  for (const c of def.claims) if (!c.truthful && !def.contradictions.some((x) => x.claim === c.id)) errors.push(`false claim ${c.id} can never be disproven`);
  for (const d of def.director) { checkCond(d.when, `director ${d.id}`); for (const e of d.gives ?? []) if (!evIds.has(e)) errors.push(`director ${d.id}: unknown evidence ${e}`); }
  for (const h of def.hints) { checkCond(h.when, `hint ${h.id}`); checkCond(h.untilSatisfied, `hint ${h.id}`); }

  const sol = def.solution;
  const culprit = idx.characters.get(sol.culprit);
  if (!culprit || culprit.role !== "suspect") errors.push(`solution culprit ${sol.culprit} is not a suspect`);
  if (!def.motives.some((m) => m.id === sol.motive)) errors.push(`solution motive ${sol.motive} unknown`);
  if (!def.methods.some((m) => m.id === sol.method)) errors.push(`solution method ${sol.method} unknown`);
  for (const g of sol.proofGroups) for (const e of g.anyOf) if (!evIds.has(e)) errors.push(`proof group ${g.id}: unknown evidence ${e}`);
  const suspects = def.characters.filter((c) => c.role === "suspect");
  if (suspects.length < 3) errors.push(`only ${suspects.length} suspects`);

  // Timeline: sorted, actors not in two places at once
  for (let i = 1; i < def.timeline.length; i++) if (toMin(def.timeline[i].time) < toMin(def.timeline[i - 1].time)) errors.push(`timeline out of order at ${def.timeline[i].time}`);
  const seenAt = new Map<string, { t: number; loc: string }>();
  for (const ev of def.timeline) {
    for (const a of ev.actors) {
      const prev = seenAt.get(a);
      if (prev && prev.t === toMin(ev.time) && prev.loc !== ev.location) errors.push(`timeline: ${a} is in two places at ${ev.time}`);
      seenAt.set(a, { t: toMin(ev.time), loc: ev.location });
    }
    for (const v of ev.verifiedBy ?? []) if (!evIds.has(v) && !claimIds.has(v)) errors.push(`timeline ${ev.time}: unknown verifier ${v}`);
  }

  if (errors.length) return { ok: false, errors, warnings, stats: {} };

  // ---------- Solvability: idealised player fixpoint ----------
  const state: GameState = createGame(idx, "validator");
  const maxCx = (cs: GameState["characters"][string]) => ({ cs: { ...cs, stress: 100, trust: 100, topicsAsked: new Proxy({}, { get: () => 99 }) as Record<string, number> }, topic: "any" });
  const addEv = (e: string) => { if (!state.evidence.some((d) => d.id === e)) { state.evidence.push({ id: e, at: 0, source: "validator" }); return true; } return false; };
  const addClaim = (c: string) => { if (!state.claims.some((k) => k.id === c)) { state.claims.push({ id: c, at: 0 }); return true; } return false; };
  const applyLine = (l: DialogueLine) => {
    let changed = false;
    for (const c of l.claims ?? []) changed = addClaim(c) || changed;
    for (const e of l.gives ?? []) changed = addEv(e) || changed;
    for (const x of l.unlocksLocations ?? []) if (!state.locations.includes(x)) { state.locations.push(x); changed = true; }
    for (const x of l.unlocksCharacters ?? []) if (!state.unlockedCharacters.includes(x)) { state.unlockedCharacters.push(x); changed = true; }
    return changed;
  };
  for (let iter = 0; iter < 60; iter++) {
    let changed = false;
    state.clock += 10000;
    tick(idx, state);
    for (const lid of state.locations) {
      if (!state.visited.includes(lid)) { state.visited.push(lid); changed = true; }
      for (const h of idx.locations.get(lid)!.hotspots) if (holds(h.requires, state)) for (const e of h.evidence ?? []) changed = addEv(e) || changed;
    }
    for (const d of [...state.evidence]) {
      const ev = idx.evidence.get(d.id)!;
      if (ev.analysis && holds(ev.analysis.requires, state)) for (const p of ev.analysis.produces ?? []) changed = addEv(p) || changed;
    }
    for (const cid of state.unlockedCharacters) {
      const ch = idx.characters.get(cid)!;
      const cs = state.characters[cid];
      const cx = maxCx(cs);
      for (const s of ch.secrets) {
        if (cs.revealedSecrets.includes(s.id)) continue;
        const ok = s.unlock.some((p) => (p.topics?.length || p.present?.some((e) => state.evidence.some((d) => d.id === e))) && holds(p.requires, state, cx));
        if (ok) { cs.revealedSecrets.push(s.id); applyLine(s.confession); changed = true; }
      }
      for (const t of ch.topics) for (const l of t.lines) if (holds(l.requires, state, cx)) changed = applyLine(l) || changed;
      for (const r of ch.reactions) if (state.evidence.some((d) => d.id === r.evidence)) for (const l of r.lines) if (holds(l.requires, state, cx)) changed = applyLine(l) || changed;
    }
    if (!changed) break;
  }

  const have = (e: string) => state.evidence.some((d) => d.id === e) || state.claims.some((c) => c.id === e);
  for (const e of def.evidence) if (!have(e.id)) errors.push(`UNREACHABLE evidence: ${e.id}`);
  for (const s of secretIds) if (!Object.values(state.characters).some((c) => c.revealedSecrets.includes(s))) errors.push(`UNREACHABLE secret: ${s}`);
  for (const l of def.locations) if (!state.locations.includes(l.id)) errors.push(`UNREACHABLE location: ${l.id}`);
  for (const c of def.characters) if (!state.unlockedCharacters.includes(c.id)) errors.push(`UNREACHABLE character: ${c.id}`);
  for (const c of def.claims) if (!have(c.id)) warnings.push(`claim never spoken: ${c.id}`);
  for (const x of def.contradictions) if (!have(x.claim) || !x.proof.some(have)) errors.push(`UNPROVABLE contradiction: ${x.id}`);
  for (const g of sol.proofGroups) if (!g.anyOf.some(have)) errors.push(`UNSATISFIABLE proof group: ${g.id}`);
  for (const t of def.topics) {
    const used = def.characters.some((c) => c.topics.some((x) => x.topic === t.id)) || def.characters.some((c) => c.secrets.some((s) => s.unlock.some((p) => p.topics?.includes(t.id))));
    if (!used) warnings.push(`topic ${t.id} has no dialogue`);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      suspects: suspects.length,
      witnesses: def.characters.filter((c) => c.role === "witness").length,
      evidence: def.evidence.length,
      redHerrings: def.evidence.filter((e) => e.redHerring).length,
      claims: def.claims.length,
      falseClaims: def.claims.filter((c) => !c.truthful).length,
      contradictions: def.contradictions.length,
      secrets: secretIds.size,
      dialogueLines: allLines.length,
      locations: def.locations.length,
      hotspots: def.locations.reduce((n, l) => n + l.hotspots.length, 0),
      timelineEvents: def.timeline.length,
      proofGroups: sol.proofGroups.length,
    },
  };
}
