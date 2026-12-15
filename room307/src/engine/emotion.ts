/**
 * Psychology & Emotion Engine.
 * Each character carries stress (0-100) and trust (0-100). Personality modulates
 * how questioning style, sensitive topics, evidence and proven lies move them.
 * Mood is derived, never stored as truth.
 */
import type { Character, CharacterState, Mood } from "./types";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export interface QuestionSignal {
  aggressive: boolean;
  respectful: boolean;
  sensitive: boolean;
  repeat: boolean;
}

export function applyQuestion(cs: CharacterState, ch: Character, s: QuestionSignal): void {
  const p = ch.personality;
  const v = p.volatility;
  let stress = 0;
  let trust = 0;
  if (s.aggressive) {
    stress += 12 * v * (p.pressureResponse === "crack" ? 1.4 : 1);
    trust -= p.pressureResponse === "shut_down" ? 12 : p.pressureResponse === "defiant" ? 4 : 6;
  }
  if (s.respectful) {
    trust += p.pressureResponse === "shut_down" ? 8 : 5;
    stress -= 3;
  }
  if (s.sensitive) stress += 7 * v;
  if (s.repeat) stress += 2;
  if (!s.aggressive && !s.sensitive && !s.repeat) {
    stress -= 1;
    trust += 1;
  }
  cs.stress = clamp(cs.stress + stress);
  cs.trust = clamp(cs.trust + trust);
}

export function applyEvidence(cs: CharacterState, ch: Character, relevant: boolean): void {
  if (relevant) cs.stress = clamp(cs.stress + 10 * ch.personality.volatility);
  else cs.trust = clamp(cs.trust - 1);
}

export function applyContradiction(cs: CharacterState, amount: number): void {
  cs.stress = clamp(cs.stress + amount);
}

export function applyReveal(cs: CharacterState, delta = 0): void {
  cs.stress = clamp(cs.stress + delta);
  cs.trust = clamp(cs.trust + 4);
}

export function computeMood(cs: CharacterState, ch: Character, justRevealed = false): Mood {
  if (justRevealed) return "relieved";
  const effective = cs.stress - (ch.personality.composure - 50) * 0.4;
  if (cs.trust < 20 && cs.stress > 35) return "hostile";
  if (effective >= 80) return "breaking";
  if (effective >= 60) return "agitated";
  if (effective >= 40) return "nervous";
  if (effective >= 18) return "guarded";
  return "calm";
}

export function initialCharacterState(ch: Character): CharacterState {
  const cs: CharacterState = {
    stress: ch.role === "expert" ? 0 : 12,
    trust: ch.personality.trust,
    revealedSecrets: [],
    topicsAsked: {},
    evidenceShown: [],
    linesSpoken: [],
    memory: [],
    mood: "calm",
    turns: 0,
  };
  cs.mood = computeMood(cs, ch);
  return cs;
}
