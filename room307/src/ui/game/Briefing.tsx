"use client";
import { useGame } from "./GameClient";
import { formatClock, useI18n } from "@/ui/i18n";
import { Portrait } from "@/ui/Portrait";

export function Briefing() {
  const { view, act, go, busy } = useGame();
  const { t, l, locale } = useI18n();
  const people = view.characters.filter((c) => c.role === "suspect");
  return (
    <section className="grid" style={{ gap: "1.6rem" }}>
      <div className="panel-title"><h2>{t("briefing")}</h2><span className="tag tag--amber">{l(view.case.setting)}</span></div>
      <article className="paper" data-testid="briefing">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
          <h2 style={{ fontSize: "2.2rem" }}>{l(view.case.title)}</h2>
          <span className="stamp stamp--in">{locale === "ar" ? "سرّي" : "Confidential"}</span>
        </div>
        <p className="file-text" style={{ fontSize: "1.05rem", lineHeight: 1.8 }}>{l(view.case.briefing)}</p>
        <h3>{t("victim")}</h3>
        <p className="file-text"><strong>{l(view.case.victim.name)}</strong>, {view.case.victim.age}. {l(view.case.victim.description)}</p>
        {!view.briefingSeen && (
          <button className="btn btn--primary" disabled={busy} data-testid="take-case" onClick={async () => { await act({ type: "briefing_seen" }); go("scenes"); }}>
            {t("beginInvestigation")}
          </button>
        )}
      </article>
      {people.length > 0 && (
        <div>
          <h3>{t("persons")}</h3>
          <div className="people">
            {view.characters.map((c) => (
              <button key={c.id} className="card person" onClick={() => go("talk", c.id)}>
                <Portrait spec={c.portrait} mood={c.mood} size={120} label={l(c.name)} />
                <span className="person__name">{l(c.name)}</span>
                <small className="muted">{l(c.occupation)}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <h3>{t("dispatches")}</h3>
        <div className="feed">
          {[...view.feed].reverse().slice(0, 25).map((f) => (
            <div key={f.id} className="feed-item"><time>{formatClock(view.case.startClock, f.at, locale).time}</time>{l(f.text)}</div>
          ))}
        </div>
      </div>
    </section>
  );
}
