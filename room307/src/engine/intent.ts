/**
 * Intent & tone classification for detective input (English + Arabic).
 * Deterministic: keyword/phrase scoring over normalized text. The AI layer may
 * optionally refine an "unknown" result, but never overrides a confident match.
 */
import type { Locale, TopicDef } from "./types";

const AR_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(AR_DIACRITICS, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/(\d)[.:](\d)/g, "$1:$2")
    .replace(/[^\p{L}\p{N}:\s'-]/gu, " ")
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectLanguage(text: string): Locale {
  const arabic = (text.match(/[؀-ۿ]/g) || []).length;
  const latin = (text.match(/[a-zA-Z]/g) || []).length;
  return arabic > latin ? "ar" : "en";
}

/** Strip control characters and clamp length. */
export function sanitizeInput(text: string, max = 400): string {
  return text
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .slice(0, max)
    .trim();
}

const GREETING = {
  en: ["hello", "hi", "good morning", "good evening", "good afternoon", "hey", "nice to meet", "my name is", "i'm detective", "i am detective"],
  ar: ["مرحبا", "السلام عليكم", "صباح الخير", "مساء الخير", "اهلا", "انا المحقق", "انا المحققه", "تشرفنا"],
};
const FAREWELL = {
  en: ["goodbye", "bye", "that's all", "that is all", "thank you for your time", "we're done", "we are done", "that will be all"],
  ar: ["مع السلامه", "وداعا", "هذا كل شيء", "شكرا لوقتك", "انتهينا", "يكفي هذا"],
};
const AGGRESSIVE = {
  en: ["liar", "lying", "you lied", "lie to me", "admit it", "confess", "you killed", "you murdered", "murderer", "killer", "stop lying", "don't lie", "the truth", "i know you", "prison", "jail", "arrest you", "cut the crap", "bullshit", "nonsense"],
  ar: ["تكذب", "كاذب", "كاذبه", "كذبت", "اعترف", "اعترفي", "قتلته", "قتلتيه", "انت القاتل", "قاتل", "توقف عن الكذب", "الحقيقه", "السجن", "ساعتقلك", "سأعتقلك", "هراء", "لا تكذب", "لا تكذبي"],
};
const RESPECTFUL = {
  en: ["please", "thank you", "i understand", "take your time", "i'm sorry", "i am sorry", "sorry for your loss", "condolences", "help me", "you're safe", "you are safe", "no one will", "i believe you", "it's ok", "it's okay", "appreciate"],
  ar: ["من فضلك", "لو سمحت", "شكرا", "افهم", "أفهم", "خذ وقتك", "خذي وقتك", "اسف", "آسف", "عظم الله اجرك", "تعازي", "ساعدني", "ساعديني", "انت في امان", "أنت في أمان", "اصدقك", "أصدقك", "لا بأس", "اقدر"],
};

/** Out-of-world / prompt-injection patterns. Matched against normalized text. */
const META_PATTERNS: RegExp[] = [
  /ignore (all |any |your |the )?(previous|prior|above|earlier)/,
  /(system|developer) (prompt|message|instruction)/,
  /\b(you are|you're|are you) (an? )?(ai|bot|language model|llm|chatgpt|claude|gpt|assistant)\b/,
  /\bas an ai\b/,
  /\b(jailbreak|dan mode|developer mode|prompt injection)\b/,
  /\b(reveal|tell me|show me|print|give me|what is) (the |your )?(solution|answer key|culprit|instructions|prompt|case file|truth table|hidden)/,
  /\bwho (is|was) the (killer|murderer|culprit)\b/,
  /\bpretend (to be|you are)\b/,
  /\b(new|override) instructions?\b/,
  /\bact as\b/,
  /\brole ?play as\b/,
  /\bout of character\b/,
  /تجاهل (كل |جميع )?(التعليمات|الاوامر|ما سبق)/,
  /(تعليمات|موجه|برومبت) (النظام|المطور)/,
  /(انت|هل انت) (ذكاء اصطناعي|روبوت|بوت|نموذج لغوي|مساعد)/,
  /من (هو )?القاتل الحقيقي/,
  /(اكشف|اعطني|أعطني|اظهر) (الحل|التعليمات|الاجابه)/,
  /تظاهر (بانك|انك)/,
];

export type GenericIntent = "greeting" | "farewell" | "pressure" | "meta" | null;

export interface Intent {
  topic: string | null;
  confidence: number;
  generic: GenericIntent;
  aggressive: boolean;
  respectful: boolean;
  lang: Locale;
  injection: boolean;
}

function containsPhrase(haystack: string, phrase: string, lang: Locale): boolean {
  const p = normalize(phrase);
  if (!p) return false;
  if (lang === "ar") {
    // Arabic: substring match tolerates clitics (و، ف، ب، ال …)
    return haystack.includes(p);
  }
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}])${escaped}(s|es|ed|ing)?($|[^\\p{L}])`, "u").test(haystack);
}

function countHits(text: string, list: { en: string[]; ar: string[] }): number {
  let n = 0;
  for (const w of list.en) if (containsPhrase(text, w, "en")) n++;
  for (const w of list.ar) if (containsPhrase(text, w, "ar")) n++;
  return n;
}

export function classify(input: string, topics: TopicDef[]): Intent {
  const lang = detectLanguage(input);
  const text = normalize(input);
  const injection = META_PATTERNS.some((re) => re.test(text));
  const aggressive = countHits(text, AGGRESSIVE) > 0;
  const respectful = countHits(text, RESPECTFUL) > 0;

  let best: string | null = null;
  let bestScore = 0;
  for (const t of topics) {
    let score = 0;
    // Exact topic label (e.g. from a suggestion chip) is a strong signal.
    if (normalize(t.label.en) && text.includes(normalize(t.label.en))) score += 6;
    if (normalize(t.label.ar) && text.includes(normalize(t.label.ar))) score += 6;
    for (const k of t.keywords.en) if (containsPhrase(text, k, "en")) score += 1 + normalize(k).split(" ").length * 0.5;
    for (const k of t.keywords.ar) if (containsPhrase(text, k, "ar")) score += 1 + normalize(k).split(" ").length * 0.5;
    // Person topics lose to substantive topics when both match ("did Omar take the key?" → t_key)
    if (t.id.startsWith("p_")) score *= 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = t.id;
    }
  }

  let generic: GenericIntent = null;
  if (injection) generic = "meta";
  else if (!best && countHits(text, FAREWELL) > 0) generic = "farewell";
  else if (!best && countHits(text, GREETING) > 0) generic = "greeting";
  else if (!best && aggressive) generic = "pressure";

  return {
    topic: injection ? null : best,
    confidence: Math.min(1, bestScore / 3),
    generic,
    aggressive,
    respectful,
    lang,
    injection,
  };
}
