/**
 * Evaluation Engine — scores a final accusation against the immutable solution.
 * Max 100: culprit 40 · motive 12 · method 12 · proof 24 · contradictions 6 · efficiency 6 · hints −2 each (max −10).
 */
import type { CaseIndex } from "./registry";
import type { Accusation, EvaluationResult, GameState } from "./types";

export function evaluate(idx: CaseIndex, state: GameState, acc: Accusation): EvaluationResult {
  const sol = idx.def.solution;
  const correct = acc.suspect === sol.culprit;
  const cited = new Set(acc.evidence);
  const satisfiedGroups = sol.proofGroups.filter((g) => g.anyOf.some((e) => cited.has(e))).map((g) => g.id);
  const missedGroups = sol.proofGroups.filter((g) => !satisfiedGroups.includes(g.id)).map((g) => g.id);
  const relevant = new Set(sol.proofGroups.flatMap((g) => g.anyOf));
  const irrelevantCited = acc.evidence.filter((e) => !relevant.has(e));

  const culprit = correct ? 40 : 0;
  const motive = acc.motive === sol.motive ? (correct ? 12 : 4) : 0;
  const method = acc.method === sol.method ? (correct ? 12 : 4) : 0;
  const proof = correct ? Math.round((24 * satisfiedGroups.length) / sol.proofGroups.length) : 0;
  const contradictions = Math.min(6, state.contradictions.length);
  const timeLeft = Math.max(0, idx.def.deadline - state.clock) / idx.def.deadline;
  const efficiency = correct ? Math.round(6 * timeLeft) : 0;
  const hintPenalty = -Math.min(10, state.hintsUsed * 2);
  const total = Math.max(0, culprit + motive + method + proof + contradictions + efficiency + hintPenalty);

  const rank: EvaluationResult["rank"] =
    !correct ? "rookie" : total >= 92 ? "legend" : total >= 80 ? "chief" : total >= 62 ? "inspector" : "detective";

  const accused = idx.characters.get(acc.suspect)!;
  const verdict = correct
    ? satisfiedGroups.length === sol.proofGroups.length
      ? { en: `Case closed. ${accused.name.en} is charged with murder, and the evidence is airtight.`, ar: `أُغلقت القضية. وُجّهت إلى ${accused.name.ar} تهمة القتل، والأدلة محكمة.` }
      : { en: `${accused.name.en} is charged — but the prosecutor flags gaps in your case file.`, ar: `وُجّهت التهمة إلى ${accused.name.ar} — لكن المدعي العام يشير إلى ثغرات في ملفك.` }
    : { en: `You arrested ${accused.name.en}. The case collapsed in court within a week — and the real killer walked free.`, ar: `اعتقلت ${accused.name.ar}. انهارت القضية في المحكمة خلال أسبوع — وبقي القاتل الحقيقي طليقًا.` };

  return {
    correct,
    score: { culprit, motive, method, proof, contradictions, efficiency, hintPenalty, total },
    rank,
    satisfiedGroups,
    missedGroups,
    irrelevantCited,
    verdict,
  };
}
