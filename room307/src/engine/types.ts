/**
 * ROOM 307 — Core domain types.
 *
 * A CaseDefinition is the immutable "Case Truth". It is authored data, frozen at
 * load time, and never mutated during play. Everything the player experiences
 * (dialogue, evidence, forensic results) is a *projection* of this truth gated by
 * the player's progress (GameState). AI models never receive the case truth —
 * they only receive a per-turn "directive" computed by the deterministic engine.
 */

export type Locale = "en" | "ar";

/** Localized text. Both languages are mandatory (enforced by the case validator). */
export interface L {
  en: string;
  ar: string;
}

export type CharacterRole = "suspect" | "witness" | "expert";

export type Stance = "truth" | "lie" | "evade" | "admission" | "neutral";

/**
 * A condition over the player's progress. All specified fields must hold.
 * Used to gate dialogue lines, hotspots, locations, director events, hints.
 */
export interface Condition {
  /** Player has discovered all of these evidence items. */
  evidence?: string[];
  /** Player has discovered at least one of these evidence items. */
  evidenceAny?: string[];
  /** These secrets (any character) have been revealed. */
  secrets?: string[];
  /** These secrets have NOT been revealed. */
  notSecrets?: string[];
  /** Player has heard these claims. */
  claims?: string[];
  /** Player has proven these contradictions. */
  contradictions?: string[];
  /** Number of proven contradictions is at least this. */
  contradictionsAtLeast?: number;
  /** Minimum investigation actions taken. */
  actionsAtLeast?: number;
  /** Character-local: stress at least (0-100). Only meaningful in a character context. */
  stressAtLeast?: number;
  /** Character-local: trust at least (0-100). */
  trustAtLeast?: number;
  /** Character-local: this topic has been asked at least N times (including now). */
  askedAtLeast?: number;
  /** Location has been visited. */
  visited?: string[];
}

/** How a secret can be unlocked. Any one path suffices. */
export interface UnlockPath {
  /** Presenting any of these evidence items in confrontation triggers this path. */
  present?: string[];
  /** Asking about any of these topics triggers this path (combined with thresholds). */
  topics?: string[];
  /** Extra requirements (evaluated in the character context). */
  requires?: Condition;
}

export interface DialogueLine {
  id: string;
  text: L;
  stance: Stance;
  /** Claims asserted by this line — recorded as testimony when spoken. */
  claims?: string[];
  /** Evidence items discovered when this line is spoken (e.g. a witness hands something over). */
  gives?: string[];
  /** Locations unlocked when this line is spoken. */
  unlocksLocations?: string[];
  /** Characters unlocked for interrogation when this line is spoken. */
  unlocksCharacters?: string[];
  /** Non-verbal tell shown to the player (micro-expression). Usually on lies. */
  tell?: L;
  /** Gating. */
  requires?: Condition;
  /** Higher wins when several lines qualify. Default 0. */
  priority?: number;
}

export interface TopicResponse {
  topic: string;
  lines: DialogueLine[];
}

export interface Secret {
  id: string;
  /** Short notebook summary once revealed. */
  summary: L;
  /** The admission line delivered at the moment of revelation. */
  confession: DialogueLine;
  unlock: UnlockPath[];
  /** Terms that must never appear in AI output while this secret is locked. */
  spoilerTerms: { en: string[]; ar: string[] };
  /** Stress change on reveal (usually negative = relief, or positive = panic). */
  stressDelta?: number;
}

export interface EvidenceReaction {
  evidence: string;
  lines: DialogueLine[];
}

export interface PortraitSpec {
  skin: string;
  hair: string;
  hairStyle: "short" | "slick" | "long" | "bun" | "bald" | "curly" | "hijab" | "grey-short";
  eyes: string;
  beard?: "none" | "stubble" | "full" | "moustache" | "goatee";
  glasses?: boolean;
  clothing: string;
  collar: "suit" | "blazer" | "shirt" | "dress" | "coat" | "uniform" | "turtleneck" | "labcoat";
  accent: string;
  age: "young" | "middle" | "older";
  build?: "slim" | "average" | "broad";
  feature?: "earrings" | "scar" | "mole" | "freckles" | "none";
}

export interface Personality {
  traits: L;
  speechStyle: L;
  /** 0-100. Higher = more composed baseline. */
  composure: number;
  /** Multiplier for stress gains (0.5 calm … 1.5 volatile). */
  volatility: number;
  /** Starting trust 0-100. */
  trust: number;
  /** How this character reacts to aggression: "shut_down" lowers trust heavily, "crack" raises stress fast. */
  pressureResponse: "shut_down" | "crack" | "defiant";
}

export interface Character {
  id: string;
  role: CharacterRole;
  name: L;
  age: number;
  occupation: L;
  /** Public dossier — what the police file says at the start. */
  bio: L;
  /** Private persona notes for AI rendering — never shown, never contains case solution. */
  persona: L;
  personality: Personality;
  portrait: PortraitSpec;
  /** Available for interrogation from the start unless gated. */
  available?: Condition;
  topics: TopicResponse[];
  reactions: EvidenceReaction[];
  secrets: Secret[];
  /** Fallback lines. */
  generic: {
    greeting: DialogueLine[];
    unknown: DialogueLine[];
    repeat: DialogueLine[];
    pressure: DialogueLine[];
    meta: DialogueLine[];
    irrelevantEvidence: DialogueLine[];
    farewell: DialogueLine[];
  };
  /** Topics with elevated sensitivity raise stress more when asked. */
  sensitiveTopics?: string[];
}

export interface TopicDef {
  id: string;
  label: L;
  keywords: { en: string[]; ar: string[] };
}

export interface ForensicAnalysis {
  /** Minutes of investigation time until results arrive. */
  duration: number;
  label: L;
  result: L;
  /** New evidence produced by the analysis (e.g. "fibre match report"). */
  produces?: string[];
  requires?: Condition;
}

export type EvidenceCategory =
  | "physical"
  | "document"
  | "digital"
  | "forensic"
  | "testimony"
  | "photo";

export interface EvidenceDef {
  id: string;
  name: L;
  category: EvidenceCategory;
  /** What the player reads when examining it. */
  description: L;
  /** Deeper detail revealed by close examination (free, but costs time). */
  detail?: L;
  /** Investigation-time stamp this evidence points to (HH:MM on the night), for the timeline. */
  time?: string;
  /** Timeline entry text, when the evidence establishes a verified event. */
  timelineNote?: L;
  icon: "photo" | "doc" | "phone" | "key" | "blood" | "pill" | "cup" | "cufflink" | "fibre" | "cctv" | "log" | "note" | "file" | "weapon" | "lock" | "car" | "statement" | "body";
  analysis?: ForensicAnalysis;
  /** Is this a red herring (used only by validator / report). */
  redHerring?: boolean;
}

export interface Hotspot {
  id: string;
  label: L;
  /** Narrative description when examined. */
  description: L;
  /** Evidence discovered here. */
  evidence?: string[];
  requires?: Condition;
  lockedText?: L;
  /** Position on the scene art, percentages. */
  x: number;
  y: number;
}

export interface LocationDef {
  id: string;
  name: L;
  description: L;
  scene: "suite" | "corridor" | "lobby" | "office" | "garage" | "lockers" | "guestroom" | "service";
  available?: Condition;
  lockedText?: L;
  hotspots: Hotspot[];
}

export interface ClaimDef {
  id: string;
  by: string;
  text: L;
  /** Is the claim true in the case truth? (validator + report only) */
  truthful: boolean;
  time?: string;
}

export interface ContradictionDef {
  id: string;
  /** The claim being contradicted. */
  claim: string;
  /** Any of these items proves the contradiction (evidence ids or claim ids). */
  proof: string[];
  explanation: L;
  /** Optional consequence: stress spike for the claimant. */
  stressOnProof?: number;
}

export interface TimelineEvent {
  time: string; // HH:MM
  text: L;
  actors: string[];
  location: string;
  /** Which evidence/claims verify this event in-game (for the reconstructed timeline). */
  verifiedBy?: string[];
}

export interface OptionDef {
  id: string;
  label: L;
}

export interface ProofGroup {
  id: string;
  label: L;
  /** Citing any of these evidence items satisfies the group. */
  anyOf: string[];
}

export interface Solution {
  culprit: string;
  motive: string;
  method: string;
  proofGroups: ProofGroup[];
  /** Narrative reconstruction shown in the final report. */
  summary: L;
}

export interface DirectorEvent {
  id: string;
  when: Condition;
  message: L;
  from: L;
  gives?: string[];
  unlocksLocations?: string[];
  unlocksCharacters?: string[];
}

export interface HintDef {
  id: string;
  /** Hint applies while this condition is NOT satisfied … */
  untilSatisfied: Condition;
  /** … and this one is satisfied (prerequisites). */
  when?: Condition;
  text: L;
}

export interface CaseDefinition {
  id: string;
  version: string;
  title: L;
  tagline: L;
  briefing: L;
  setting: L;
  victim: { name: L; age: number; description: L };
  /** In-game clock start (investigation day), minutes since midnight. */
  startClock: number;
  /** Soft deadline in investigation minutes. */
  deadline: number;
  characters: Character[];
  topics: TopicDef[];
  locations: LocationDef[];
  evidence: EvidenceDef[];
  claims: ClaimDef[];
  contradictions: ContradictionDef[];
  timeline: TimelineEvent[];
  motives: OptionDef[];
  methods: OptionDef[];
  solution: Solution;
  director: DirectorEvent[];
  hints: HintDef[];
}

/* ------------------------------------------------------------------ */
/* Mutable per-game state                                              */
/* ------------------------------------------------------------------ */

export interface CharacterState {
  stress: number;
  trust: number;
  revealedSecrets: string[];
  topicsAsked: Record<string, number>;
  evidenceShown: string[];
  linesSpoken: string[];
  /** Short rolling memory of what the detective said/showed (for AI rendering & callbacks). */
  memory: string[];
  mood: Mood;
  turns: number;
}

export type Mood = "calm" | "guarded" | "nervous" | "agitated" | "breaking" | "relieved" | "hostile";

export interface DiscoveredEvidence {
  id: string;
  at: number;
  source: string;
  examined?: boolean;
}

export interface ForensicRequest {
  evidence: string;
  requestedAt: number;
  readyAt: number;
  delivered: boolean;
}

export interface KnownClaim {
  id: string;
  at: number;
}

export interface NotebookNote {
  id: string;
  text: string;
  at: number;
}

export interface BoardNode {
  id: string;
  kind: "evidence" | "character" | "claim" | "note";
  ref: string;
  x: number;
  y: number;
}

export interface BoardLink {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface Accusation {
  suspect: string;
  motive: string;
  method: string;
  evidence: string[];
}

export interface ScoreBreakdown {
  culprit: number;
  motive: number;
  method: number;
  proof: number;
  contradictions: number;
  efficiency: number;
  hintPenalty: number;
  total: number;
}

export interface EvaluationResult {
  correct: boolean;
  score: ScoreBreakdown;
  rank: "rookie" | "detective" | "inspector" | "chief" | "legend";
  satisfiedGroups: string[];
  missedGroups: string[];
  irrelevantCited: string[];
  verdict: L;
}

export interface AiUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  fallbacks: number;
  budgetExhausted: boolean;
}

export interface FeedItem {
  id: string;
  at: number;
  kind: "evidence" | "location" | "character" | "secret" | "contradiction" | "forensic" | "director" | "hint" | "system";
  text: L;
  ref?: string;
}

export interface GameState {
  id: string;
  caseId: string;
  caseVersion: string;
  status: "active" | "closed";
  /** Minutes elapsed since startClock. */
  clock: number;
  actions: number;
  evidence: DiscoveredEvidence[];
  forensics: ForensicRequest[];
  locations: string[];
  visited: string[];
  hotspotsSearched: string[];
  characters: Record<string, CharacterState>;
  unlockedCharacters: string[];
  claims: KnownClaim[];
  contradictions: { id: string; at: number }[];
  failedContradictions: number;
  notes: NotebookNote[];
  board: { nodes: BoardNode[]; links: BoardLink[] };
  hintsUsed: number;
  directorFired: string[];
  feed: FeedItem[];
  accusation?: Accusation;
  result?: EvaluationResult;
  ai: AiUsage;
  briefingSeen: boolean;
}

export interface TranscriptMessage {
  id: string;
  character: string;
  speaker: "detective" | "character" | "system";
  text: L | null;
  /** Free text (player input or AI-rendered line) and its language. */
  raw?: string;
  rawLang?: Locale;
  lineId?: string;
  tell?: L;
  stance?: Stance;
  evidence?: string;
  mood?: Mood;
  at: number;
  ai?: boolean;
}
