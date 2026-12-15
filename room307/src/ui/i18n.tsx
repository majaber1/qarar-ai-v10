"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { L, Locale } from "@/engine/types";

const STRINGS = {
  appName: { en: "ROOM 307", ar: "الغرفة 307" },
  newInvestigation: { en: "Open a new investigation", ar: "افتح تحقيقًا جديدًا" },
  continueInvestigation: { en: "Continue", ar: "متابعة" },
  savedCases: { en: "Case files", ar: "ملفات القضايا" },
  noSaved: { en: "No open case files.", ar: "لا توجد ملفات مفتوحة." },
  language: { en: "العربية", ar: "English" },
  sound: { en: "Sound", ar: "الصوت" },
  on: { en: "on", ar: "تشغيل" },
  off: { en: "off", ar: "إيقاف" },
  aiMode: { en: "AI mode", ar: "وضع الذكاء الاصطناعي" },
  classicMode: { en: "Classic (offline) dialogue", ar: "حوار كلاسيكي (دون اتصال)" },
  loading: { en: "Pulling the case file…", ar: "جارٍ سحب ملف القضية…" },
  // nav
  nav_hq: { en: "Case file", ar: "ملف القضية" },
  nav_scenes: { en: "Scenes", ar: "المواقع" },
  nav_talk: { en: "Interrogate", ar: "استجواب" },
  nav_evidence: { en: "Evidence", ar: "الأدلة" },
  nav_board: { en: "Board", ar: "اللوحة" },
  nav_timeline: { en: "Timeline", ar: "الخط الزمني" },
  nav_notebook: { en: "Notebook", ar: "الدفتر" },
  nav_accuse: { en: "Accuse", ar: "الاتهام" },
  // hud
  day: { en: "Day", ar: "اليوم" },
  deadline: { en: "Prosecutor's deadline", ar: "مهلة المدعي العام" },
  hint: { en: "Ask the captain", ar: "اسأل النقيب" },
  noHint: { en: "The captain shrugs. You're on your own.", ar: "النقيب يهزّ كتفيه. أنت وحدك." },
  hintsUsed: { en: "hints used", ar: "تلميحات مستخدمة" },
  // briefing
  briefing: { en: "Briefing", ar: "الإحاطة" },
  victim: { en: "Victim", ar: "الضحية" },
  beginInvestigation: { en: "Take the case", ar: "تسلّم القضية" },
  dispatches: { en: "Dispatches", ar: "البلاغات" },
  persons: { en: "Persons of interest", ar: "الأشخاص محل الاهتمام" },
  // scenes
  locked: { en: "Locked", ar: "مغلق" },
  visited: { en: "Visited", ar: "تمت الزيارة" },
  enter: { en: "Go there", ar: "اذهب إلى هناك" },
  back: { en: "Back", ar: "رجوع" },
  search: { en: "Search", ar: "فتّش" },
  searched: { en: "Searched", ar: "تم التفتيش" },
  found: { en: "You found", ar: "عثرت على" },
  nothingNew: { en: "Nothing new here.", ar: "لا جديد هنا." },
  close: { en: "Close", ar: "إغلاق" },
  // interrogation
  chooseSomeone: { en: "Choose who to bring into the room.", ar: "اختر من تُدخله إلى الغرفة." },
  suspects: { en: "Suspects", ar: "المشتبه بهم" },
  witnesses: { en: "Witnesses", ar: "الشهود" },
  experts: { en: "Experts", ar: "الخبراء" },
  askPlaceholder: { en: "Ask anything… (English or Arabic)", ar: "اسأل أي شيء… (بالعربية أو الإنجليزية)" },
  ask: { en: "Ask", ar: "اسأل" },
  presentEvidence: { en: "Present evidence", ar: "اعرض دليلًا" },
  topics: { en: "Lines of questioning", ar: "محاور الأسئلة" },
  mood: { en: "Demeanour", ar: "الحالة" },
  stress: { en: "Stress", ar: "التوتر" },
  trust: { en: "Trust", ar: "الثقة" },
  tell: { en: "Tell", ar: "إشارة" },
  thinking: { en: "…", ar: "…" },
  secretRevealed: { en: "Breakthrough", ar: "اختراق" },
  contradictionHint: { en: "That doesn't square with something in your file. Check the notebook.", ar: "هذا لا يتّسق مع شيء في ملفك. راجع الدفتر." },
  endInterview: { en: "End interview", ar: "إنهاء الاستجواب" },
  noTranscript: { en: "The room is silent. Make the first move.", ar: "الغرفة صامتة. ابدأ أنت." },
  // evidence
  examine: { en: "Examine closely", ar: "افحص عن قرب" },
  sendLab: { en: "Send to lab", ar: "أرسل إلى المختبر" },
  labPending: { en: "At the lab — results at", ar: "في المختبر — النتائج عند" },
  labDone: { en: "Lab result", ar: "نتيجة المختبر" },
  waitLab: { en: "Wait for the lab", ar: "انتظر المختبر" },
  passTime: { en: "Let an hour pass", ar: "دع ساعة تمرّ" },
  noEvidence: { en: "Your evidence locker is empty. Search the scenes.", ar: "خزانة أدلتك فارغة. فتّش المواقع." },
  closerLook: { en: "Closer look", ar: "نظرة أقرب" },
  cat_physical: { en: "Physical", ar: "مادي" },
  cat_document: { en: "Document", ar: "وثيقة" },
  cat_digital: { en: "Digital", ar: "رقمي" },
  cat_forensic: { en: "Forensic", ar: "جنائي" },
  cat_testimony: { en: "Statement", ar: "إفادة" },
  cat_photo: { en: "Photo", ar: "صورة" },
  all: { en: "All", ar: "الكل" },
  // board
  boardHelp: { en: "Pin items, drag them, then select two pins to tie a string between them.", ar: "ثبّت العناصر واسحبها، ثم اختر دبوسين لتربط بينهما بخيط." },
  pin: { en: "Pin", ar: "ثبّت" },
  pinned: { en: "Pinned", ar: "مثبّت" },
  unpin: { en: "Remove", ar: "إزالة" },
  linkMode: { en: "Connect", ar: "اربط" },
  clearBoard: { en: "Clear board", ar: "امسح اللوحة" },
  saved: { en: "Saved", ar: "تم الحفظ" },
  // timeline
  verified: { en: "Verified", ar: "مُثبت" },
  claimed: { en: "Claimed", ar: "مُدّعى" },
  disproven: { en: "Disproven", ar: "مُفنّد" },
  emptyTimeline: { en: "No times established yet.", ar: "لم تُثبت أي أوقات بعد." },
  // notebook
  testimony: { en: "Testimony", ar: "الإفادات" },
  challenge: { en: "Challenge", ar: "اطعن" },
  chooseProof: { en: "What proves this is false?", ar: "ما الذي يثبت أن هذا كاذب؟" },
  proven: { en: "Lie exposed", ar: "كذبة مكشوفة" },
  notProven: { en: "That doesn't disprove it. Think again.", ar: "هذا لا يفنّده. فكّر مجددًا." },
  myNotes: { en: "My notes", ar: "ملاحظاتي" },
  addNote: { en: "Write it down", ar: "دوّنها" },
  notePlaceholder: { en: "A hunch, a time, a name…", ar: "حدس، وقت، اسم…" },
  breakthroughs: { en: "Breakthroughs", ar: "الاختراقات" },
  contradictions: { en: "Contradictions proven", ar: "التناقضات المثبتة" },
  noTestimony: { en: "Nobody has told you anything yet.", ar: "لم يخبرك أحد بشيء بعد." },
  // accuse
  accuseTitle: { en: "Name the killer", ar: "سمِّ القاتل" },
  accuseWarn: { en: "An accusation is final. The case file goes to the prosecutor.", ar: "الاتهام نهائي. يذهب ملف القضية إلى المدعي العام." },
  who: { en: "Who", ar: "من" },
  why: { en: "Why", ar: "لماذا" },
  how: { en: "How", ar: "كيف" },
  proof: { en: "Proof (up to 6)", ar: "الأدلة (حتى 6)" },
  submitAccusation: { en: "Make the arrest", ar: "نفّذ الاعتقال" },
  confirmAccusation: { en: "Are you sure? There is no going back.", ar: "هل أنت متأكد؟ لا رجعة في ذلك." },
  confirm: { en: "Confirm", ar: "تأكيد" },
  cancel: { en: "Cancel", ar: "إلغاء" },
  incomplete: { en: "Choose a suspect, a motive, a method and at least one piece of evidence.", ar: "اختر مشتبهًا ودافعًا وطريقة ودليلًا واحدًا على الأقل." },
  // report
  report: { en: "Final investigation report", ar: "التقرير النهائي للتحقيق" },
  viewReport: { en: "Read the final report", ar: "اقرأ التقرير النهائي" },
  score: { en: "Score", ar: "النتيجة" },
  rank: { en: "Rank", ar: "الرتبة" },
  rank_rookie: { en: "Rookie", ar: "مبتدئ" },
  rank_detective: { en: "Detective", ar: "محقق" },
  rank_inspector: { en: "Inspector", ar: "مفتش" },
  rank_chief: { en: "Chief Inspector", ar: "كبير المفتشين" },
  rank_legend: { en: "Legend of Marsa Bay", ar: "أسطورة خليج المرسى" },
  s_culprit: { en: "Culprit", ar: "الجاني" },
  s_motive: { en: "Motive", ar: "الدافع" },
  s_method: { en: "Method", ar: "الطريقة" },
  s_proof: { en: "Chain of proof", ar: "سلسلة الإثبات" },
  s_contradictions: { en: "Lies exposed", ar: "أكاذيب مكشوفة" },
  s_efficiency: { en: "Efficiency", ar: "الكفاءة" },
  s_hints: { en: "Hints", ar: "التلميحات" },
  theTruth: { en: "What really happened", ar: "ما حدث فعلًا" },
  yourCase: { en: "Your case", ar: "قضيتك" },
  covered: { en: "Covered", ar: "مُغطّى" },
  gap: { en: "Gap", ar: "ثغرة" },
  missed: { en: "Evidence you never found", ar: "أدلة لم تعثر عليها" },
  playAgain: { en: "New investigation", ar: "تحقيق جديد" },
  home: { en: "Title screen", ar: "الشاشة الرئيسية" },
  closedCase: { en: "This case is closed.", ar: "هذه القضية مغلقة." },
  // errors
  errorGeneric: { en: "The line went dead. Try again.", ar: "انقطع الخط. حاول مجددًا." },
  retry: { en: "Retry", ar: "أعد المحاولة" },
  offline: { en: "Connection lost — your progress is saved on the server.", ar: "انقطع الاتصال — تقدّمك محفوظ على الخادم." },
  notFound: { en: "No such case file.", ar: "لا يوجد ملف قضية كهذا." },
  // moods
  mood_calm: { en: "Calm", ar: "هادئ" },
  mood_guarded: { en: "Guarded", ar: "متحفّظ" },
  mood_nervous: { en: "Nervous", ar: "متوتر" },
  mood_agitated: { en: "Agitated", ar: "مضطرب" },
  mood_breaking: { en: "Breaking", ar: "على وشك الانهيار" },
  mood_relieved: { en: "Relieved", ar: "مرتاح" },
  mood_hostile: { en: "Hostile", ar: "عدائي" },
  minutes: { en: "min", ar: "د" },
  actions: { en: "actions", ar: "إجراءات" },
} satisfies Record<string, L>;

export type StringKey = keyof typeof STRINGS;

interface Ctx {
  locale: Locale;
  dir: "rtl" | "ltr";
  t: (k: StringKey) => string;
  l: (x: L | null | undefined) => string;
  setLocale: (l: Locale) => void;
}

const LocaleContext = createContext<Ctx | null>(null);

export function LocaleProvider({ children, initial }: { children: ReactNode; initial: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(initial);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    document.cookie = `r307_lang=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  const value = useMemo<Ctx>(() => ({
    locale,
    dir: locale === "ar" ? "rtl" : "ltr",
    t: (k) => STRINGS[k][locale],
    l: (x) => (x ? x[locale] : ""),
    setLocale,
  }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): Ctx {
  const c = useContext(LocaleContext);
  if (!c) throw new Error("LocaleProvider missing");
  return c;
}

export function formatClock(startMinutes: number, elapsed: number, locale: Locale): { day: number; time: string } {
  const total = startMinutes + elapsed;
  const day = Math.floor(total / 1440) + 1;
  const m = total % 1440;
  const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return { day, time: locale === "ar" ? time.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]) : time };
}
