/**
 * Player View projection — the ONLY shape of game data that leaves the server.
 * It is derived from GameState + CaseDefinition and contains only what the
 * player has legitimately discovered. The solution, the truth timeline,
 * truthfulness flags, red-herring flags, unrevealed secrets, the contradiction
 * table and unrevealed dialogue are never included while the case is open.
 */
import { holds } from "./game";
import type { CaseIndex } from "./registry";
import type { GameState, L, Mood, PortraitSpec } from "./types";

export interface ViewCharacter {
  id: string;
  role: string;
  name: L;
  age: number;
  occupation: L;
  bio: L;
  portrait: PortraitSpec;
  mood: Mood;
  stressBand: 0 | 1 | 2 | 3 | 4;
  trustBand: 0 | 1 | 2 | 3 | 4;
  secrets: { id: string; summary: L }[];
  claims: string[];
  shown: string[];
  turns: number;
}

export interface ViewEvidence {
  id: string;
  name: L;
  category: string;
  icon: string;
  description: L;
  detail: L | null;
  examined: boolean;
  time?: string;
  at: number;
  source: string;
  lab: null | { label: L; status: "available" | "pending" | "done"; readyAt?: number; result?: L };
}

export interface PlayerView {
  id: string;
  status: GameState["status"];
  case: { id: string; title: L; tagline: L; briefing: L; setting: L; victim: { name: L; age: number; description: L }; startClock: number; deadline: number };
  clock: number;
  actions: number;
  briefingSeen: boolean;
  characters: ViewCharacter[];
  locations: {
    id: string; name: L; description: L; scene: string; available: boolean; visited: boolean; lockedText?: L;
    hotspots: { id: string; label: L; x: number; y: number; searched: boolean; description?: L; locked: boolean; lockedText?: L }[];
  }[];
  evidence: ViewEvidence[];
  claims: { id: string; by: string; text: L; time?: string; at: number; disproven: boolean }[];
  contradictions: { id: string; claim: string; explanation: L; at: number }[];
  failedContradictions: number;
  timeline: { time: string; text: L; source: string; kind: "verified" | "claim" }[];
  notes: GameState["notes"];
  board: GameState["board"];
  feed: GameState["feed"];
  hintsUsed: number;
  topics: { id: string; label: L }[];
  motives: { id: string; label: L }[];
  methods: { id: string; label: L }[];
  ai: GameState["ai"];
  accusation?: GameState["accusation"];
  result?: GameState["result"];
  /** Only present once the case is closed. */
  truth?: {
    culprit: string;
    culpritProfile: { name: L; portrait: PortraitSpec; occupation: L };
    motive: string;
    method: string;
    summary: L;
    timeline: { time: string; text: L }[];
    proofGroups: { id: string; label: L; anyOf: string[] }[];
    missedEvidence: { id: string; name: L }[];
    contradictionsMissed: number;
  };
}

const band = (n: number) => Math.min(4, Math.floor(n / 20)) as 0 | 1 | 2 | 3 | 4;

export function toView(idx: CaseIndex, state: GameState): PlayerView {
  const def = idx.def;
  const disproven = new Set(state.contradictions.map((c) => def.contradictions.find((x) => x.id === c.id)!.claim));

  const characters: ViewCharacter[] = state.unlockedCharacters.map((id) => {
    const ch = idx.characters.get(id)!;
    const cs = state.characters[id];
    return {
      id, role: ch.role, name: ch.name, age: ch.age, occupation: ch.occupation, bio: ch.bio, portrait: ch.portrait,
      mood: cs.mood, stressBand: band(cs.stress), trustBand: band(cs.trust),
      secrets: ch.secrets.filter((s) => cs.revealedSecrets.includes(s.id)).map((s) => ({ id: s.id, summary: s.summary })),
      claims: state.claims.filter((c) => idx.claims.get(c.id)!.by === id).map((c) => c.id),
      shown: cs.evidenceShown, turns: cs.turns,
    };
  });

  const locations = def.locations.map((loc) => {
    const available = state.locations.includes(loc.id);
    return {
      id: loc.id, name: loc.name, description: loc.description, scene: loc.scene, available, visited: state.visited.includes(loc.id),
      lockedText: available ? undefined : loc.lockedText,
      hotspots: available
        ? loc.hotspots.map((h) => {
            const searched = state.hotspotsSearched.includes(h.id);
            const locked = !holds(h.requires, state);
            return { id: h.id, label: h.label, x: h.x, y: h.y, searched, description: searched ? h.description : undefined, locked, lockedText: locked ? h.lockedText : undefined };
          })
        : [],
    };
  });

  const evidence: ViewEvidence[] = state.evidence.map((d) => {
    const ev = idx.evidence.get(d.id)!;
    const req = state.forensics.find((f) => f.evidence === d.id);
    let lab: ViewEvidence["lab"] = null;
    if (ev.analysis && holds(ev.analysis.requires, state)) {
      lab = !req ? { label: ev.analysis.label, status: "available" }
        : req.delivered ? { label: ev.analysis.label, status: "done", result: ev.analysis.result }
        : { label: ev.analysis.label, status: "pending", readyAt: req.readyAt };
    }
    return { id: ev.id, name: ev.name, category: ev.category, icon: ev.icon, description: ev.description, detail: d.examined ? ev.detail ?? null : null, examined: !!d.examined, time: ev.time, at: d.at, source: d.source, lab };
  });

  const claims = state.claims.map((k) => {
    const c = idx.claims.get(k.id)!;
    return { id: c.id, by: c.by, text: c.text, time: c.time, at: k.at, disproven: disproven.has(c.id) };
  });

  const timeline: PlayerView["timeline"] = [];
  for (const d of state.evidence) {
    const ev = idx.evidence.get(d.id)!;
    if (ev.time && ev.timelineNote) timeline.push({ time: ev.time, text: ev.timelineNote, source: ev.id, kind: "verified" });
  }
  for (const k of state.claims) {
    const c = idx.claims.get(k.id)!;
    if (c.time) timeline.push({ time: c.time, text: c.text, source: c.id, kind: "claim" });
  }
  const sortKey = (t: string) => { const [h, m] = t.split(":").map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
  timeline.sort((a, b) => sortKey(a.time) - sortKey(b.time));

  const view: PlayerView = {
    id: state.id,
    status: state.status,
    case: { id: def.id, title: def.title, tagline: def.tagline, briefing: def.briefing, setting: def.setting, victim: def.victim, startClock: def.startClock, deadline: def.deadline },
    clock: state.clock,
    actions: state.actions,
    briefingSeen: state.briefingSeen,
    characters,
    locations,
    evidence,
    claims,
    contradictions: state.contradictions.map((c) => {
      const x = def.contradictions.find((y) => y.id === c.id)!;
      return { id: c.id, claim: x.claim, explanation: x.explanation, at: c.at };
    }),
    failedContradictions: state.failedContradictions,
    timeline,
    notes: state.notes,
    board: state.board,
    feed: state.feed.slice(-60),
    hintsUsed: state.hintsUsed,
    topics: def.topics.filter((t) => !t.id.startsWith("p_") || state.unlockedCharacters.includes(t.id.slice(2))).map((t) => ({ id: t.id, label: t.label })),
    motives: def.motives,
    methods: def.methods,
    ai: state.ai,
    accusation: state.accusation,
    result: state.result,
  };

  if (state.status === "closed") {
    const sol = def.solution;
    const relevant = new Set(sol.proofGroups.flatMap((g) => g.anyOf));
    view.truth = {
      culprit: sol.culprit,
      culpritProfile: { name: idx.characters.get(sol.culprit)!.name, portrait: idx.characters.get(sol.culprit)!.portrait, occupation: idx.characters.get(sol.culprit)!.occupation },
      motive: sol.motive, method: sol.method, summary: sol.summary,
      timeline: def.timeline.map((t) => ({ time: t.time, text: t.text })),
      proofGroups: sol.proofGroups,
      missedEvidence: [...relevant].filter((e) => !state.evidence.some((d) => d.id === e)).map((e) => ({ id: e, name: idx.evidence.get(e)!.name })),
      contradictionsMissed: def.contradictions.length - state.contradictions.length,
    };
  }
  return view;
}
