/**
 * ROOM 307 — Game engine (deterministic, authoritative).
 *
 * Responsibilities:
 *  - Evidence Engine: discovery via exploration, testimony and forensics.
 *  - Suspect / Witness Agents: topic routing, line selection, secret disclosure gates.
 *  - Character Memory Engine: per-character memory of what was asked and shown.
 *  - Contradiction Engine: validates claim-vs-proof pairs against the case truth.
 *  - Game Director: timed/conditional events and on-demand hints.
 *
 * All functions mutate the passed GameState and return a description of what
 * changed. The CaseDefinition is frozen and never mutated.
 */
import { applyContradiction, applyEvidence, applyQuestion, applyReveal, computeMood, initialCharacterState } from "./emotion";
import { classify, sanitizeInput, type Intent } from "./intent";
import type { CaseIndex } from "./registry";
import type {
  Accusation,
  Character,
  CharacterState,
  Condition,
  DialogueLine,
  EvaluationResult,
  FeedItem,
  GameState,
  L,
  Mood,
  Secret,
  Stance,
} from "./types";
import { evaluate } from "./evaluation";

export const COST = { question: 3, present: 5, travel: 10, search: 12, examine: 4, forensic: 5, contradiction: 4 } as const;

export class GameError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

let feedSeq = 0;
const fid = () => `f${Date.now().toString(36)}${(feedSeq++).toString(36)}`;

/* ---------------------------------------------------------------- */
/* Conditions                                                        */
/* ---------------------------------------------------------------- */

export interface CharCtx {
  cs: CharacterState;
  topic?: string | null;
}

export function holds(cond: Condition | undefined, state: GameState, cx?: CharCtx): boolean {
  if (!cond) return true;
  const ev = (id: string) => state.evidence.some((e) => e.id === id);
  const secretRevealed = (id: string) => Object.values(state.characters).some((c) => c.revealedSecrets.includes(id));
  if (cond.evidence && !cond.evidence.every(ev)) return false;
  if (cond.evidenceAny && !cond.evidenceAny.some(ev)) return false;
  if (cond.secrets && !cond.secrets.every(secretRevealed)) return false;
  if (cond.notSecrets && cond.notSecrets.some(secretRevealed)) return false;
  if (cond.claims && !cond.claims.every((c) => state.claims.some((k) => k.id === c))) return false;
  if (cond.contradictions && !cond.contradictions.every((c) => state.contradictions.some((k) => k.id === c))) return false;
  if (cond.contradictionsAtLeast !== undefined && state.contradictions.length < cond.contradictionsAtLeast) return false;
  if (cond.actionsAtLeast !== undefined && state.actions < cond.actionsAtLeast) return false;
  if (cond.visited && !cond.visited.every((v) => state.visited.includes(v))) return false;
  if (cond.stressAtLeast !== undefined && (!cx || cx.cs.stress < cond.stressAtLeast)) return false;
  if (cond.trustAtLeast !== undefined && (!cx || cx.cs.trust < cond.trustAtLeast)) return false;
  if (cond.askedAtLeast !== undefined && (!cx || !cx.topic || (cx.cs.topicsAsked[cx.topic] ?? 0) < cond.askedAtLeast)) return false;
  return true;
}

/* ---------------------------------------------------------------- */
/* Creation & ticking                                                */
/* ---------------------------------------------------------------- */

export function createGame(idx: CaseIndex, id: string): GameState {
  const def = idx.def;
  const state: GameState = {
    id,
    caseId: def.id,
    caseVersion: def.version,
    status: "active",
    clock: 0,
    actions: 0,
    evidence: [],
    forensics: [],
    locations: [],
    visited: [],
    hotspotsSearched: [],
    characters: Object.fromEntries(def.characters.map((c) => [c.id, initialCharacterState(c)])),
    unlockedCharacters: [],
    claims: [],
    contradictions: [],
    failedContradictions: 0,
    notes: [],
    board: { nodes: [], links: [] },
    hintsUsed: 0,
    directorFired: [],
    feed: [],
    ai: { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, fallbacks: 0, budgetExhausted: false },
    briefingSeen: false,
  };
  tick(idx, state, true);
  return state;
}

function pushFeed(state: GameState, item: Omit<FeedItem, "id" | "at">): FeedItem {
  const f: FeedItem = { id: fid(), at: state.clock, ...item };
  state.feed.push(f);
  if (state.feed.length > 200) state.feed.splice(0, state.feed.length - 200);
  return f;
}

export function discover(idx: CaseIndex, state: GameState, evidenceId: string, source: string, out: FeedItem[]): boolean {
  if (state.evidence.some((e) => e.id === evidenceId)) return false;
  const ev = idx.evidence.get(evidenceId);
  if (!ev) throw new GameError("bad_evidence", `Unknown evidence ${evidenceId}`);
  state.evidence.push({ id: evidenceId, at: state.clock, source });
  out.push(pushFeed(state, { kind: "evidence", ref: evidenceId, text: { en: `New evidence: ${ev.name.en}`, ar: `دليل جديد: ${ev.name.ar}` } }));
  return true;
}

function unlockLocation(idx: CaseIndex, state: GameState, locId: string, out: FeedItem[], silent = false) {
  if (state.locations.includes(locId)) return;
  const loc = idx.locations.get(locId);
  if (!loc) return;
  state.locations.push(locId);
  if (!silent) out.push(pushFeed(state, { kind: "location", ref: locId, text: { en: `Location unlocked: ${loc.name.en}`, ar: `موقع جديد متاح: ${loc.name.ar}` } }));
}

function unlockCharacter(idx: CaseIndex, state: GameState, charId: string, out: FeedItem[], silent = false) {
  if (state.unlockedCharacters.includes(charId)) return;
  const ch = idx.characters.get(charId);
  if (!ch) return;
  state.unlockedCharacters.push(charId);
  if (!silent) out.push(pushFeed(state, { kind: "character", ref: charId, text: { en: `${ch.name.en} is available for questioning.`, ar: `${ch.name.ar} متاح(ة) للاستجواب.` } }));
}

/** Advance world state: forensic deliveries, unlocks, director events. */
export function tick(idx: CaseIndex, state: GameState, initial = false): FeedItem[] {
  const out: FeedItem[] = [];
  for (let pass = 0; pass < 6; pass++) {
    const before = state.evidence.length + state.locations.length + state.unlockedCharacters.length + state.directorFired.length;
    for (const req of state.forensics) {
      if (!req.delivered && req.readyAt <= state.clock) {
        req.delivered = true;
        const ev = idx.evidence.get(req.evidence)!;
        const a = ev.analysis!;
        out.push(pushFeed(state, { kind: "forensic", ref: ev.id, text: { en: `Lab result — ${a.label.en}: ${a.result.en}`, ar: `نتيجة المختبر — ${a.label.ar}: ${a.result.ar}` } }));
        for (const p of a.produces ?? []) discover(idx, state, p, `lab:${ev.id}`, out);
      }
    }
    for (const loc of idx.def.locations) if (holds(loc.available, state)) unlockLocation(idx, state, loc.id, out, initial);
    for (const ch of idx.def.characters) {
      // Characters gated only by director events have available === undefined but
      // are explicitly listed in a director unlock: those wait for the event.
      const gatedByDirector = idx.def.director.some((d) => d.unlocksCharacters?.includes(ch.id));
      if (!gatedByDirector && holds(ch.available, state)) unlockCharacter(idx, state, ch.id, out, initial);
    }
    for (const d of idx.def.director) {
      if (state.directorFired.includes(d.id) || !holds(d.when, state)) continue;
      state.directorFired.push(d.id);
      out.push(pushFeed(state, { kind: "director", ref: d.id, text: { en: `${d.from.en}: “${d.message.en}”`, ar: `${d.from.ar}: «${d.message.ar}»` } }));
      for (const e of d.gives ?? []) discover(idx, state, e, `director:${d.id}`, out);
      for (const l of d.unlocksLocations ?? []) unlockLocation(idx, state, l, out);
      for (const c of d.unlocksCharacters ?? []) unlockCharacter(idx, state, c, out);
    }
    const after = state.evidence.length + state.locations.length + state.unlockedCharacters.length + state.directorFired.length;
    if (after === before) break;
  }
  return out;
}

function spend(idx: CaseIndex, state: GameState, minutes: number): FeedItem[] {
  state.clock += minutes;
  state.actions += 1;
  return tick(idx, state);
}

function assertActive(state: GameState) {
  if (state.status !== "active") throw new GameError("closed", "This investigation is closed.");
}

/* ---------------------------------------------------------------- */
/* Exploration & evidence                                            */
/* ---------------------------------------------------------------- */

export function visit(idx: CaseIndex, state: GameState, locId: string) {
  assertActive(state);
  const loc = idx.locations.get(locId);
  if (!loc) throw new GameError("bad_location", "Unknown location");
  if (!state.locations.includes(locId)) throw new GameError("locked", loc.lockedText?.en ?? "Locked");
  let feed: FeedItem[] = [];
  if (!state.visited.includes(locId)) {
    state.visited.push(locId);
    feed = spend(idx, state, COST.travel);
  }
  return { feed };
}

export function search(idx: CaseIndex, state: GameState, locId: string, hotspotId: string) {
  assertActive(state);
  const loc = idx.locations.get(locId);
  if (!loc || !state.locations.includes(locId)) throw new GameError("locked", "Location not available");
  const hs = loc.hotspots.find((h) => h.id === hotspotId);
  if (!hs) throw new GameError("bad_hotspot", "Unknown hotspot");
  if (!state.visited.includes(locId)) state.visited.push(locId);
  if (!holds(hs.requires, state)) return { locked: true, text: hs.lockedText ?? { en: "Not yet.", ar: "ليس بعد." }, feed: [] as FeedItem[], newEvidence: [] as string[] };
  const out: FeedItem[] = [];
  const newEvidence: string[] = [];
  if (!state.hotspotsSearched.includes(hs.id)) {
    state.hotspotsSearched.push(hs.id);
    out.push(...spend(idx, state, COST.search));
  }
  for (const e of hs.evidence ?? []) if (discover(idx, state, e, `search:${hs.id}`, out)) newEvidence.push(e);
  out.push(...tick(idx, state));
  return { locked: false, text: hs.description, feed: out, newEvidence };
}

export function examine(idx: CaseIndex, state: GameState, evId: string) {
  assertActive(state);
  const d = state.evidence.find((e) => e.id === evId);
  if (!d) throw new GameError("not_found", "Evidence not in your possession");
  let feed: FeedItem[] = [];
  if (!d.examined) {
    d.examined = true;
    feed = spend(idx, state, COST.examine);
  }
  return { feed, detail: idx.evidence.get(evId)!.detail ?? null };
}

export function requestForensics(idx: CaseIndex, state: GameState, evId: string) {
  assertActive(state);
  if (!state.evidence.some((e) => e.id === evId)) throw new GameError("not_found", "Evidence not in your possession");
  const ev = idx.evidence.get(evId)!;
  if (!ev.analysis) throw new GameError("no_analysis", "The lab has nothing to run on this.");
  if (!holds(ev.analysis.requires, state)) throw new GameError("not_ready", "The lab needs more context first.");
  if (state.forensics.some((f) => f.evidence === evId)) throw new GameError("duplicate", "Already sent to the lab.");
  state.forensics.push({ evidence: evId, requestedAt: state.clock, readyAt: state.clock + COST.forensic + ev.analysis.duration, delivered: false });
  const feed = spend(idx, state, COST.forensic);
  feed.push(pushFeed(state, { kind: "forensic", ref: evId, text: { en: `Sent to the lab: ${ev.analysis.label.en} (~${Math.round(ev.analysis.duration / 60 * 10) / 10}h)`, ar: `أُرسل إلى المختبر: ${ev.analysis.label.ar} (~${Math.round(ev.analysis.duration / 60 * 10) / 10} ساعة)` } }));
  return { feed };
}

/** Let investigation time pass until the next lab result (or one hour). */
export function wait(idx: CaseIndex, state: GameState) {
  assertActive(state);
  const pending = state.forensics.filter((f) => !f.delivered).map((f) => f.readyAt);
  const target = pending.length ? Math.max(state.clock + 1, Math.min(...pending)) : state.clock + 60;
  state.clock = target;
  return { feed: tick(idx, state) };
}

/* ---------------------------------------------------------------- */
/* Interrogation                                                     */
/* ---------------------------------------------------------------- */

export interface TurnOutcome {
  kind: "topic" | "generic" | "reaction" | "secret";
  lineId: string;
  text: L;
  stance: Stance;
  tell?: L;
  mood: Mood;
  revealedSecret?: { id: string; summary: L };
  newClaims: string[];
  newEvidence: string[];
  feed: FeedItem[];
  intent?: Intent;
  /** A claim just made conflicts with something the player already holds. */
  contradictionHint: boolean;
  /** Line was a repeat. */
  repeated: boolean;
  /** Information for the AI renderer — never contains locked truth. */
  directive: Directive;
}

export interface Directive {
  characterId: string;
  stance: Stance;
  mood: Mood;
  stress: number;
  trust: number;
  /** Exactly what the character conveys this turn, both languages. */
  convey: L;
  tell?: L;
  playerInput?: string;
  presentedEvidence?: L;
  revealed: boolean;
}

function characterOf(idx: CaseIndex, state: GameState, charId: string): { ch: Character; cs: CharacterState } {
  const ch = idx.characters.get(charId);
  if (!ch) throw new GameError("bad_character", "Unknown person");
  if (!state.unlockedCharacters.includes(charId)) throw new GameError("locked", "Not available for questioning yet");
  return { ch, cs: state.characters[charId] };
}

function selectLine(lines: DialogueLine[] | undefined, state: GameState, cx: CharCtx): { line: DialogueLine; repeated: boolean } | null {
  if (!lines?.length) return null;
  const ok = lines.filter((l) => holds(l.requires, state, cx));
  if (!ok.length) return null;
  const top = Math.max(...ok.map((l) => l.priority ?? 0));
  const tier = ok.filter((l) => (l.priority ?? 0) === top);
  const fresh = tier.find((l) => !cx.cs.linesSpoken.includes(l.id));
  if (fresh) return { line: fresh, repeated: false };
  return { line: tier[cx.cs.turns % tier.length], repeated: true };
}

function rotate(lines: DialogueLine[], n: number): DialogueLine {
  return lines[n % lines.length];
}

function isSensitive(ch: Character, cs: CharacterState, topic: string | null): boolean {
  if (!topic) return false;
  if (ch.sensitiveTopics?.includes(topic)) return true;
  return ch.secrets.some((s) => !cs.revealedSecrets.includes(s.id) && s.unlock.some((p) => p.topics?.includes(topic)));
}

function reveal(idx: CaseIndex, state: GameState, ch: Character, cs: CharacterState, secret: Secret, out: FeedItem[], newClaims: string[], newEvidence: string[]) {
  cs.revealedSecrets.push(secret.id);
  applyReveal(cs, secret.stressDelta ?? 0);
  out.push(pushFeed(state, { kind: "secret", ref: secret.id, text: { en: `${ch.name.en}: ${secret.summary.en}`, ar: `${ch.name.ar}: ${secret.summary.ar}` } }));
  applyLineEffects(idx, state, ch, cs, secret.confession, out, newClaims, newEvidence);
}

function applyLineEffects(idx: CaseIndex, state: GameState, ch: Character, cs: CharacterState, line: DialogueLine, out: FeedItem[], newClaims: string[], newEvidence: string[]) {
  if (!cs.linesSpoken.includes(line.id)) cs.linesSpoken.push(line.id);
  for (const c of line.claims ?? []) {
    if (!state.claims.some((k) => k.id === c) && idx.claims.has(c)) {
      state.claims.push({ id: c, at: state.clock });
      newClaims.push(c);
    }
  }
  for (const e of line.gives ?? []) if (discover(idx, state, e, `testimony:${ch.id}`, out)) newEvidence.push(e);
  for (const l of line.unlocksLocations ?? []) unlockLocation(idx, state, l, out);
  for (const c of line.unlocksCharacters ?? []) unlockCharacter(idx, state, c, out);
}

function remember(cs: CharacterState, note: string) {
  cs.memory.push(note);
  if (cs.memory.length > 14) cs.memory.splice(0, cs.memory.length - 14);
}

function claimHasAvailableProof(idx: CaseIndex, state: GameState, claimId: string): boolean {
  return idx.def.contradictions.some(
    (x) =>
      x.claim === claimId &&
      !state.contradictions.some((c) => c.id === x.id) &&
      x.proof.some((p) => state.evidence.some((e) => e.id === p) || state.claims.some((c) => c.id === p)),
  );
}

function finishTurn(
  idx: CaseIndex,
  state: GameState,
  ch: Character,
  cs: CharacterState,
  kind: TurnOutcome["kind"],
  line: DialogueLine,
  repeated: boolean,
  revealedSecret: Secret | undefined,
  feed: FeedItem[],
  newClaims: string[],
  newEvidence: string[],
  extras: { intent?: Intent; playerInput?: string; presentedEvidence?: L },
): TurnOutcome {
  let text = line.text;
  if (repeated && kind !== "secret") {
    const rep = rotate(ch.generic.repeat, cs.turns);
    text = { en: `${rep.text.en} ${line.text.en}`, ar: `${rep.text.ar} ${line.text.ar}` };
  }
  feed.push(...tick(idx, state));
  cs.mood = computeMood(cs, ch, !!revealedSecret && (revealedSecret.stressDelta ?? 0) <= 0);
  const contradictionHint = newClaims.some((c) => claimHasAvailableProof(idx, state, c));
  return {
    kind,
    lineId: line.id,
    text,
    stance: line.stance,
    tell: line.tell,
    mood: cs.mood,
    revealedSecret: revealedSecret ? { id: revealedSecret.id, summary: revealedSecret.summary } : undefined,
    newClaims,
    newEvidence,
    feed,
    intent: extras.intent,
    contradictionHint,
    repeated,
    directive: {
      characterId: ch.id,
      stance: line.stance,
      mood: cs.mood,
      stress: cs.stress,
      trust: cs.trust,
      convey: text,
      tell: line.tell,
      playerInput: extras.playerInput,
      presentedEvidence: extras.presentedEvidence,
      revealed: !!revealedSecret,
    },
  };
}

export function interrogate(idx: CaseIndex, state: GameState, charId: string, rawInput: string, refinedTopic?: string | null): TurnOutcome {
  assertActive(state);
  const { ch, cs } = characterOf(idx, state, charId);
  const input = sanitizeInput(rawInput);
  if (!input) throw new GameError("empty", "Say something, detective.");
  const intent = classify(input, idx.def.topics);
  if (!intent.topic && !intent.generic && refinedTopic && idx.topics.has(refinedTopic)) {
    intent.topic = refinedTopic;
    intent.confidence = 0.5;
  }
  const topic = intent.topic;
  cs.turns += 1;
  const prevAsked = topic ? cs.topicsAsked[topic] ?? 0 : 0;
  if (topic) cs.topicsAsked[topic] = prevAsked + 1;
  applyQuestion(cs, ch, { aggressive: intent.aggressive, respectful: intent.respectful, sensitive: isSensitive(ch, cs, topic), repeat: prevAsked >= 2 });
  remember(cs, topic ? `Detective asked about: ${idx.topics.get(topic)!.label.en}${intent.aggressive ? " (aggressively)" : ""}` : `Detective said: "${input.slice(0, 80)}"`);

  const feed = spend(idx, state, COST.question);
  const newClaims: string[] = [];
  const newEvidence: string[] = [];
  const cx: CharCtx = { cs, topic };

  // 1. Topic-triggered secret disclosure
  if (topic && !intent.injection) {
    for (const s of ch.secrets) {
      if (cs.revealedSecrets.includes(s.id)) continue;
      if (s.unlock.some((p) => p.topics?.includes(topic) && holds(p.requires, state, cx))) {
        reveal(idx, state, ch, cs, s, feed, newClaims, newEvidence);
        return finishTurn(idx, state, ch, cs, "secret", s.confession, false, s, feed, newClaims, newEvidence, { intent, playerInput: input });
      }
    }
  }

  // 2. Line selection
  let picked: { line: DialogueLine; repeated: boolean } | null = null;
  let kind: TurnOutcome["kind"] = "topic";
  if (intent.generic === "meta") {
    picked = { line: rotate(ch.generic.meta, cs.turns), repeated: false };
    kind = "generic";
  } else if (topic) {
    picked = selectLine(ch.topics.find((t) => t.topic === topic)?.lines, state, cx);
  }
  if (!picked) {
    kind = "generic";
    const pool =
      intent.generic === "greeting" ? ch.generic.greeting :
      intent.generic === "farewell" ? ch.generic.farewell :
      intent.aggressive ? ch.generic.pressure :
      ch.generic.unknown;
    picked = { line: rotate(pool, cs.turns), repeated: false };
  }
  applyLineEffects(idx, state, ch, cs, picked.line, feed, newClaims, newEvidence);
  return finishTurn(idx, state, ch, cs, kind, picked.line, picked.repeated, undefined, feed, newClaims, newEvidence, { intent, playerInput: input });
}

export function present(idx: CaseIndex, state: GameState, charId: string, evId: string): TurnOutcome {
  assertActive(state);
  const { ch, cs } = characterOf(idx, state, charId);
  if (!state.evidence.some((e) => e.id === evId)) throw new GameError("not_found", "Evidence not in your possession");
  const ev = idx.evidence.get(evId)!;
  cs.turns += 1;
  const firstTime = !cs.evidenceShown.includes(evId);
  if (firstTime) cs.evidenceShown.push(evId);
  const relevant = ch.reactions.some((r) => r.evidence === evId) || ch.secrets.some((s) => s.unlock.some((p) => p.present?.includes(evId)));
  if (firstTime) applyEvidence(cs, ch, relevant);
  remember(cs, `Detective showed: ${ev.name.en}`);
  const feed = spend(idx, state, COST.present);
  const newClaims: string[] = [];
  const newEvidence: string[] = [];
  const cx: CharCtx = { cs, topic: null };

  for (const s of ch.secrets) {
    if (cs.revealedSecrets.includes(s.id)) continue;
    if (s.unlock.some((p) => p.present?.includes(evId) && holds(p.requires, state, cx))) {
      reveal(idx, state, ch, cs, s, feed, newClaims, newEvidence);
      return finishTurn(idx, state, ch, cs, "secret", s.confession, false, s, feed, newClaims, newEvidence, { presentedEvidence: ev.name });
    }
  }
  let picked = selectLine(ch.reactions.find((r) => r.evidence === evId)?.lines, state, cx);
  let kind: TurnOutcome["kind"] = "reaction";
  if (!picked) {
    picked = { line: rotate(ch.generic.irrelevantEvidence, cs.turns), repeated: false };
    kind = "generic";
  }
  applyLineEffects(idx, state, ch, cs, picked.line, feed, newClaims, newEvidence);
  return finishTurn(idx, state, ch, cs, kind, picked.line, picked.repeated, undefined, feed, newClaims, newEvidence, { presentedEvidence: ev.name });
}

/* ---------------------------------------------------------------- */
/* Contradictions                                                    */
/* ---------------------------------------------------------------- */

export function proveContradiction(idx: CaseIndex, state: GameState, claimId: string, proofId: string) {
  assertActive(state);
  if (!state.claims.some((c) => c.id === claimId)) throw new GameError("not_found", "You haven't heard that statement.");
  const haveProof = state.evidence.some((e) => e.id === proofId) || state.claims.some((c) => c.id === proofId);
  if (!haveProof) throw new GameError("not_found", "You don't have that proof.");
  const feed = spend(idx, state, COST.contradiction);
  const x = idx.def.contradictions.find((c) => c.claim === claimId && c.proof.includes(proofId));
  if (!x) {
    state.failedContradictions += 1;
    return { ok: false as const, feed };
  }
  if (state.contradictions.some((c) => c.id === x.id)) return { ok: true as const, already: true, contradiction: x.id, explanation: x.explanation, feed };
  state.contradictions.push({ id: x.id, at: state.clock });
  const claim = idx.claims.get(claimId)!;
  const cs = state.characters[claim.by];
  if (cs) {
    applyContradiction(cs, x.stressOnProof ?? 15);
    remember(cs, `Detective proved a lie: "${claim.text.en}"`);
    const ch = idx.characters.get(claim.by)!;
    cs.mood = computeMood(cs, ch);
  }
  feed.push(pushFeed(state, { kind: "contradiction", ref: x.id, text: { en: `Contradiction proven: ${x.explanation.en}`, ar: `تناقض مُثبت: ${x.explanation.ar}` } }));
  feed.push(...tick(idx, state));
  return { ok: true as const, already: false, contradiction: x.id, explanation: x.explanation, feed };
}

/* ---------------------------------------------------------------- */
/* Director hints, notes, board                                      */
/* ---------------------------------------------------------------- */

export function hint(idx: CaseIndex, state: GameState) {
  assertActive(state);
  const h = idx.def.hints.find((x) => holds(x.when, state) && !holds(x.untilSatisfied, state));
  if (!h) return { text: null as L | null, feed: [] as FeedItem[] };
  state.hintsUsed += 1;
  const feed = [pushFeed(state, { kind: "hint", ref: h.id, text: h.text })];
  return { text: h.text, feed };
}

export function addNote(state: GameState, text: string) {
  const clean = sanitizeInput(text, 1000);
  if (!clean) throw new GameError("empty", "Empty note");
  if (state.notes.length >= 200) throw new GameError("limit", "Notebook is full");
  const note = { id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: clean, at: state.clock };
  state.notes.push(note);
  return note;
}

export function deleteNote(state: GameState, id: string) {
  state.notes = state.notes.filter((n) => n.id !== id);
}

export function setBoard(idx: CaseIndex, state: GameState, board: GameState["board"]) {
  const nodes = (board.nodes ?? []).slice(0, 120).filter((n) => {
    if (typeof n.x !== "number" || typeof n.y !== "number") return false;
    if (n.kind === "evidence") return state.evidence.some((e) => e.id === n.ref);
    if (n.kind === "character") return state.unlockedCharacters.includes(n.ref);
    if (n.kind === "claim") return state.claims.some((c) => c.id === n.ref);
    if (n.kind === "note") return state.notes.some((c) => c.id === n.ref);
    return false;
  }).map((n) => ({ id: String(n.id).slice(0, 40), kind: n.kind, ref: n.ref, x: Math.max(0, Math.min(100, n.x)), y: Math.max(0, Math.min(100, n.y)) }));
  const ids = new Set(nodes.map((n) => n.id));
  const links = (board.links ?? []).slice(0, 200).filter((l) => ids.has(l.from) && ids.has(l.to) && l.from !== l.to)
    .map((l) => ({ id: String(l.id).slice(0, 40), from: l.from, to: l.to, label: l.label ? sanitizeInput(l.label, 60) : undefined }));
  state.board = { nodes, links };
  void idx;
}

/* ---------------------------------------------------------------- */
/* Accusation                                                        */
/* ---------------------------------------------------------------- */

export function accuse(idx: CaseIndex, state: GameState, acc: Accusation): EvaluationResult {
  assertActive(state);
  const ch = idx.characters.get(acc.suspect);
  if (!ch || ch.role !== "suspect") throw new GameError("bad_suspect", "Choose a suspect");
  if (!idx.def.motives.some((m) => m.id === acc.motive)) throw new GameError("bad_motive", "Choose a motive");
  if (!idx.def.methods.some((m) => m.id === acc.method)) throw new GameError("bad_method", "Choose a method");
  const evidence = [...new Set(acc.evidence)].filter((e) => state.evidence.some((d) => d.id === e)).slice(0, 6);
  const accusation = { ...acc, evidence };
  const result = evaluate(idx, state, accusation);
  state.accusation = accusation;
  state.result = result;
  state.status = "closed";
  pushFeed(state, { kind: "system", text: result.verdict });
  return result;
}
