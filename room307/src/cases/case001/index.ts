import type { CaseDefinition } from "../../engine/types";
import { characters } from "./characters";
import { claims, contradictions, director, evidence, hints, locations, methods, motives, solution, timeline, topics } from "./world";

export const case001: CaseDefinition = {
  id: "case001",
  version: "1.0.0",
  title: { en: "Room 307", ar: "الغرفة 307" },
  tagline: { en: "Everyone in the Saffron Grand had a reason to lie. Only one had a reason to kill.", ar: "كل من في فندق الزعفران الكبير كان لديه سبب ليكذب. واحد فقط كان لديه سبب ليقتل." },
  setting: { en: "Saffron Grand Hotel, Marsa Bay — the morning after the storm.", ar: "فندق الزعفران الكبير، خليج المرسى — صباح ما بعد العاصفة." },
  briefing: {
    en: "At 06:40 a housekeeper found property magnate Nadim Haddad dead on the bathroom floor of Suite 307. The night patrol wrote 'slip and fall'. But Haddad was a man with a long list of enemies, the storm sealed the hotel all night, and the coroner has questions. Five people had business with him that night. Find out which of them is lying — and which one is a killer.",
    ar: "في الساعة 06:40 عثرت عاملة التنظيف على قطب العقارات نديم حداد ميتًا على أرضية حمّام الجناح 307. كتبت دورية الليل 'انزلاق وسقوط'. لكن حداد كان رجلًا بقائمة طويلة من الأعداء، والعاصفة أغلقت الفندق طوال الليل، والطبيب الشرعي لديه أسئلة. خمسة أشخاص كانت لهم شؤون معه تلك الليلة. اكتشف من منهم يكذب — ومن منهم قاتل.",
  },
  victim: {
    name: { en: "Nadim Haddad", ar: "نديم حداد" },
    age: 58,
    description: { en: "Founder of Haddad Holdings. Built half of Marsa Bay's skyline — and tore down some of it.", ar: "مؤسس شركة حداد القابضة. بنى نصف أفق خليج المرسى — وهدم بعضه." },
  },
  startClock: 8 * 60,
  deadline: 48 * 60,
  characters,
  topics,
  locations,
  evidence,
  claims,
  contradictions,
  timeline,
  motives,
  methods,
  solution,
  director,
  hints,
};
