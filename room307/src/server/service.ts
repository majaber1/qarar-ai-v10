/**
 * Game service — orchestrates load → engine → AI rendering → save.
 * This is the "AI Game Director" boundary on the server: every player action
 * passes through here, is validated, applied deterministically, optionally
 * rendered by an LLM, and persisted atomically with optimistic concurrency.
 */
import crypto from "node:crypto";
import * as engine from "../engine/game";
import { GameError } from "../engine/game";
import { getCase } from "../engine/registry";
import type { Accusation, BoardLink, BoardNode, Locale, TranscriptMessage } from "../engine/types";
import { toView, type PlayerView } from "../engine/view";
import { classify } from "../engine/intent";
import { loadAiConfig } from "../ai/providers";
import { aiStatus, refineTopic, renderLine } from "../ai/renderer";
import { appendMessages, insertGame, listGames, loadGame, loadTranscript, logAiUsage, saveGame } from "./db";

const DEFAULT_CASE = "case001";

export function newGame(playerId: string, caseId = DEFAULT_CASE): PlayerView {
  const idx = getCase(caseId);
  const state = engine.createGame(idx, crypto.randomUUID());
  insertGame(playerId, state);
  return toView(idx, state);
}

export function games(playerId: string) {
  return listGames(playerId);
}

export function getView(playerId: string, gameId: string): PlayerView {
  const g = loadGame(playerId, gameId);
  if (!g) throw new GameError("game_not_found", "Investigation not found");
  return toView(getCase(g.state.caseId), g.state);
}

export function transcript(playerId: string, gameId: string, character: string): TranscriptMessage[] {
  const g = loadGame(playerId, gameId);
  if (!g) throw new GameError("game_not_found", "Investigation not found");
  if (!/^[a-z0-9_]{1,32}$/.test(character)) throw new GameError("bad_character", "Bad character id");
  return loadTranscript(gameId, character);
}

/* ---------------- Action validation ---------------- */

const str = (v: unknown, max = 64) => {
  if (typeof v !== "string" || !v || v.length > max) throw new GameError("bad_request", "Invalid field");
  return v;
};
const id = (v: unknown) => {
  const s = str(v, 64);
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) throw new GameError("bad_request", "Invalid id");
  return s;
};

export type Action =
  | { type: "visit"; location: string }
  | { type: "search"; location: string; hotspot: string }
  | { type: "examine"; evidence: string }
  | { type: "forensics"; evidence: string }
  | { type: "wait" }
  | { type: "ask"; character: string; text: string; lang: Locale }
  | { type: "present"; character: string; evidence: string; lang: Locale }
  | { type: "contradiction"; claim: string; proof: string }
  | { type: "hint" }
  | { type: "note_add"; text: string }
  | { type: "note_delete"; id: string }
  | { type: "board"; nodes: BoardNode[]; links: BoardLink[] }
  | { type: "briefing_seen" }
  | { type: "accuse"; accusation: Accusation };

export function parseAction(body: unknown): Action {
  if (!body || typeof body !== "object") throw new GameError("bad_request", "Missing action");
  const b = body as Record<string, unknown>;
  const lang = (b.lang === "ar" ? "ar" : "en") as Locale;
  switch (b.type) {
    case "visit": return { type: "visit", location: id(b.location) };
    case "search": return { type: "search", location: id(b.location), hotspot: id(b.hotspot) };
    case "examine": return { type: "examine", evidence: id(b.evidence) };
    case "forensics": return { type: "forensics", evidence: id(b.evidence) };
    case "wait": return { type: "wait" };
    case "ask": return { type: "ask", character: id(b.character), text: str(b.text, 600), lang };
    case "present": return { type: "present", character: id(b.character), evidence: id(b.evidence), lang };
    case "contradiction": return { type: "contradiction", claim: id(b.claim), proof: id(b.proof) };
    case "hint": return { type: "hint" };
    case "note_add": return { type: "note_add", text: str(b.text, 1000) };
    case "note_delete": return { type: "note_delete", id: id(b.id) };
    case "board": {
      if (!Array.isArray(b.nodes) || !Array.isArray(b.links)) throw new GameError("bad_request", "Invalid board");
      return { type: "board", nodes: b.nodes as BoardNode[], links: b.links as BoardLink[] };
    }
    case "briefing_seen": return { type: "briefing_seen" };
    case "accuse": {
      const a = b.accusation as Record<string, unknown> | undefined;
      if (!a || !Array.isArray(a.evidence)) throw new GameError("bad_request", "Invalid accusation");
      return { type: "accuse", accusation: { suspect: id(a.suspect), motive: id(a.motive), method: id(a.method), evidence: a.evidence.slice(0, 6).map(id) } };
    }
    default:
      throw new GameError("bad_request", "Unknown action");
  }
}

export interface ActionResult {
  view: PlayerView;
  outcome?: unknown;
  messages?: TranscriptMessage[];
}

const mid = () => crypto.randomUUID();

export async function act(playerId: string, gameId: string, action: Action): Promise<ActionResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = loadGame(playerId, gameId);
    if (!g) throw new GameError("game_not_found", "Investigation not found");
    const idx = getCase(g.state.caseId);
    const state = g.state;
    let outcome: unknown;
    let messages: TranscriptMessage[] | undefined;

    switch (action.type) {
      case "visit": outcome = engine.visit(idx, state, action.location); break;
      case "search": outcome = engine.search(idx, state, action.location, action.hotspot); break;
      case "examine": outcome = engine.examine(idx, state, action.evidence); break;
      case "forensics": outcome = engine.requestForensics(idx, state, action.evidence); break;
      case "wait": outcome = engine.wait(idx, state); break;
      case "contradiction": outcome = engine.proveContradiction(idx, state, action.claim, action.proof); break;
      case "hint": outcome = engine.hint(idx, state); break;
      case "note_add": outcome = engine.addNote(state, action.text); break;
      case "note_delete": engine.deleteNote(state, action.id); break;
      case "board": engine.setBoard(idx, state, { nodes: action.nodes, links: action.links }); break;
      case "briefing_seen": state.briefingSeen = true; break;
      case "accuse": outcome = engine.accuse(idx, state, action.accusation); break;
      case "ask":
      case "present": {
        const history = loadTranscript(gameId, action.character, 12);
        let refined: string | null = null;
        if (action.type === "ask") {
          const quick = classify(action.text, idx.def.topics);
          if (!quick.topic && !quick.generic) refined = await refineTopic(idx, state, action.text);
        }
        const turn = action.type === "ask"
          ? engine.interrogate(idx, state, action.character, action.text, refined)
          : engine.present(idx, state, action.character, action.evidence);
        const cfg = loadAiConfig();
        const rendered = await renderLine(idx, state, turn.directive, action.lang, history);
        if (rendered.usage) logAiUsage(gameId, cfg.provider, cfg.model, rendered.usage.input, rendered.usage.output, rendered.usage.cost, rendered.ai, rendered.reason);
        const now = state.clock;
        const detective: TranscriptMessage = action.type === "ask"
          ? { id: mid(), character: action.character, speaker: "detective", text: null, raw: action.text.slice(0, 600), rawLang: action.lang, at: now }
          : { id: mid(), character: action.character, speaker: "detective", text: idx.evidence.get(action.evidence)!.name, evidence: action.evidence, at: now };
        const reply: TranscriptMessage = {
          id: mid(), character: action.character, speaker: "character", text: turn.text, lineId: turn.lineId, tell: turn.tell,
          mood: turn.mood, at: now, ai: rendered.ai, ...(rendered.ai ? { raw: rendered.text!, rawLang: action.lang } : {}),
        };
        messages = [detective, reply];
        outcome = {
          kind: turn.kind, mood: turn.mood, tell: turn.tell, revealedSecret: turn.revealedSecret, newClaims: turn.newClaims,
          newEvidence: turn.newEvidence, feed: turn.feed, contradictionHint: turn.contradictionHint, ai: rendered.ai,
          topic: turn.intent?.topic ?? null,
        };
        if (saveGame(playerId, state, g.version)) {
          appendMessages(gameId, messages);
          return { view: toView(idx, state), outcome, messages };
        }
        continue; // conflict → retry from fresh state
      }
    }
    if (saveGame(playerId, state, g.version)) return { view: toView(idx, state), outcome, messages };
  }
  throw new GameError("conflict", "The case file was updated elsewhere. Please retry.");
}

export function meta() {
  return { ai: aiStatus(), cases: [{ id: "case001" }], version: "1.0.0" };
}
