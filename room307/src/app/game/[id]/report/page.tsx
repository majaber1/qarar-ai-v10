"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlayerView } from "@/engine/view";
import { api } from "@/ui/api";
import { useI18n, type StringKey } from "@/ui/i18n";
import { Portrait } from "@/ui/Portrait";

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, l, locale, setLocale } = useI18n();
  const router = useRouter();
  const [view, setView] = useState<PlayerView | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    api.getGame(id).then((r) => {
      if (r.view.status !== "closed") router.replace(`/game/${id}`);
      else setView(r.view);
    }).catch(() => setErr(true));
  }, [id, router]);

  if (err) return <main className="title-screen"><p>{t("notFound")}</p></main>;
  if (!view || !view.result || !view.truth || !view.accusation) return <main className="title-screen"><p className="typing">{t("loading")}</p></main>;

  const r = view.result;
  const truth = view.truth;
  const acc = view.accusation;
  const accused = view.characters.find((c) => c.id === acc.suspect);
  const culprit = truth.culpritProfile;
  const rows: [StringKey, number, number][] = [
    ["s_culprit", r.score.culprit, 40], ["s_motive", r.score.motive, 12], ["s_method", r.score.method, 12],
    ["s_proof", r.score.proof, 24], ["s_contradictions", r.score.contradictions, 6], ["s_efficiency", r.score.efficiency, 6], ["s_hints", r.score.hintPenalty, 0],
  ];
  const evName = (e: string) => l(view.evidence.find((x) => x.id === e)?.name) || e;

  return (
    <main className="main" style={{ maxWidth: 1000, margin: "0 auto" }} data-testid="report">
      <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        <h1 style={{ fontSize: "2.4rem", margin: 0 }}>{t("report")}</h1>
        <button className="btn btn--ghost" onClick={() => setLocale(locale === "en" ? "ar" : "en")}>{t("language")}</button>
      </div>
      <div className={`verdict-banner${r.correct ? "" : " verdict-banner--wrong"}`} data-testid="verdict">
        <span className={`stamp stamp--in`} style={{ fontSize: "1.4rem", marginBottom: "0.6rem" }}>{r.correct ? (locale === "ar" ? "مُدان" : "Charged") : (locale === "ar" ? "اعتقال خاطئ" : "Wrongful arrest")}</span>
        <p style={{ margin: "0.6rem 0 0" }}>{l(r.verdict)}</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.4rem", marginTop: "1.4rem" }}>
        <div className="paper">
          <h2>{t("score")}</h2>
          <div className="report-score" data-testid="score">{r.score.total}<small style={{ fontSize: "1.4rem" }}>/100</small></div>
          <p><strong>{t("rank")}:</strong> <span data-testid="rank">{t(`rank_${r.rank}` as StringKey)}</span></p>
          <table className="score-table"><tbody>
            {rows.map(([k, v, max]) => <tr key={k}><td>{t(k)}</td><td>{v}{max ? ` / ${max}` : ""}</td></tr>)}
          </tbody></table>
        </div>
        <div className="paper">
          <h2>{t("yourCase")}</h2>
          {accused && <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}><Portrait spec={accused.portrait} mood="breaking" size={90} /><div><strong>{l(accused.name)}</strong><br /><small className="muted">{l(view.motives.find((m) => m.id === acc.motive)?.label)}</small><br /><small className="muted">{l(view.methods.find((m) => m.id === acc.method)?.label)}</small></div></div>}
          <h3 style={{ marginTop: "1rem" }}>{t("s_proof")}</h3>
          {truth.proofGroups.map((g) => {
            const ok = r.satisfiedGroups.includes(g.id);
            return <p key={g.id} style={{ margin: "0.2rem 0" }}><span className={`tag ${ok ? "tag--green" : "tag--red"}`}>{ok ? t("covered") : t("gap")}</span> {l(g.label)}</p>;
          })}
          <p className="muted" style={{ fontSize: "0.85rem" }}>{acc.evidence.map(evName).join(" · ")}</p>
        </div>
      </div>

      <section className="paper" style={{ marginTop: "1.4rem" }}>
        <h2>{t("theTruth")}</h2>
        {culprit && <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "1rem" }}><Portrait spec={culprit.portrait} mood="hostile" size={100} /><h3 data-testid="culprit">{l(culprit.name)}</h3></div>}
        <p className="file-text" style={{ lineHeight: 1.9 }}>{l(truth.summary)}</p>
        <div className="timeline" style={{ marginTop: "1rem" }}>
          {truth.timeline.map((e, i) => <div key={i} className="tl-item" style={{ background: "transparent" }}><span className="tl-time" style={{ color: "#7a4a12" }}>{e.time}</span><span>{l(e.text)}</span></div>)}
        </div>
        {truth.missedEvidence.length > 0 && (
          <>
            <h3>{t("missed")}</h3>
            <p>{truth.missedEvidence.map((m) => l(m.name)).join(" · ")}</p>
          </>
        )}
      </section>
      <div style={{ display: "flex", gap: "0.8rem", marginTop: "1.4rem", flexWrap: "wrap" }}>
        <button className="btn btn--primary" data-testid="play-again" onClick={async () => { const n = await api.newGame(); router.push(`/game/${n.view.id}`); }}>{t("playAgain")}</button>
        <button className="btn" onClick={() => router.push("/")}>{t("home")}</button>
      </div>
    </main>
  );
}
