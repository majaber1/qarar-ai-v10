/**
 * AI output guardrails. An AI-rendered line is accepted only if it stays inside
 * the facts the engine authorised for this turn. Anything else falls back to the
 * authored line — the Case Truth can never be altered or leaked by a model.
 */
import type { CaseIndex } from "../engine/registry";
import type { GameState, Locale } from "../engine/types";

const BREAKS_FOURTH_WALL = [
  /\bas an ai\b/i, /\blanguage model\b/i, /\bsystem prompt\b/i, /\binstructions?\b.*\b(given|provided)\b/i,
  /\b(openai|anthropic|claude|gpt|gemini|llama)\b/i, /\bi('m| am) (just )?an? (ai|assistant|bot)\b/i,
  /\bdirective\b/i, /\bconvey\b/i, /\bstance\b/i, /<\/?[a-z_]+>/i,
  /نموذج لغوي/, /ذكاء اصطناعي/, /تعليمات النظام/, /بصفتي مساعد/,
];

/** Terms that must never appear while the associated secret is locked (all characters). */
export function lockedSpoilerTerms(idx: CaseIndex, state: GameState): string[] {
  const out: string[] = [];
  for (const ch of idx.def.characters) {
    const cs = state.characters[ch.id];
    for (const s of ch.secrets) {
      if (cs?.revealedSecrets.includes(s.id)) continue;
      out.push(...s.spoilerTerms.en.map((t) => t.toLowerCase()), ...s.spoilerTerms.ar);
    }
  }
  return out.filter(Boolean);
}

export interface GuardResult {
  ok: boolean;
  reason?: string;
}

const TIME_RE = /\b([01]?\d|2[0-3])[:.][0-5]\d\b/g;
const NUM_RE = /\d+(?:[.,]\d+)?/g;

export function checkRendered(
  text: string,
  convey: string,
  lang: Locale,
  idx: CaseIndex,
  state: GameState,
  speakerId: string,
  playerInput = "",
): GuardResult {
  const t = text.trim();
  if (!t) return { ok: false, reason: "empty" };
  if (t.length > Math.max(600, convey.length * 3)) return { ok: false, reason: "too_long" };
  if (BREAKS_FOURTH_WALL.some((re) => re.test(t))) return { ok: false, reason: "fourth_wall" };
  if (lang === "ar" && !/[؀-ۿ]/.test(t)) return { ok: false, reason: "wrong_language" };
  if (lang === "en" && /[؀-ۿ]/.test(t) && !/[؀-ۿ]/.test(convey)) return { ok: false, reason: "wrong_language" };

  const lower = t.toLowerCase();
  const allowed = (convey + " " + playerInput + " " + idx.def.victim.name.en + " " + idx.def.victim.name.ar).toLowerCase();
  for (const term of lockedSpoilerTerms(idx, state)) {
    if (lower.includes(term) && !allowed.includes(term)) return { ok: false, reason: `spoiler:${term}` };
  }
  // No invented times or numbers.
  const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const norm = western(t);
  const allowedNorm = western(allowed);
  for (const m of norm.match(TIME_RE) ?? []) if (!allowedNorm.includes(m.replace(".", ":")) && !allowedNorm.includes(m)) return { ok: false, reason: `invented_time:${m}` };
  for (const m of norm.match(NUM_RE) ?? []) if (!allowedNorm.includes(m)) return { ok: false, reason: `invented_number:${m}` };
  // No naming people who aren't in the authorised line or the question (prevents invented accusations).
  for (const ch of idx.def.characters) {
    if (ch.id === speakerId) continue;
    for (const name of [ch.name.en, ch.name.ar]) {
      const parts = name.replace(/^(Dr\.|د\.)\s*/, "").split(/\s+/).filter((p) => p.length > 2);
      for (const p of parts) {
        const pl = p.toLowerCase();
        if (lower.includes(pl) && !allowed.includes(pl)) return { ok: false, reason: `unauthorised_name:${p}` };
      }
    }
  }
  return { ok: true };
}
