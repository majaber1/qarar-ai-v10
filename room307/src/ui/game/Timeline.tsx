"use client";
import { useGame } from "./GameClient";
import { useI18n } from "@/ui/i18n";

export function Timeline() {
  const { view } = useGame();
  const { t, l } = useI18n();
  const disproven = new Set(view.claims.filter((c) => c.disproven).map((c) => c.id));
  return (
    <section>
      <div className="panel-title">
        <h2>{t("nav_timeline")}</h2>
        <span className="tag tag--amber">● {t("verified")}</span>
        <span className="tag tag--steel">○ {t("claimed")}</span>
      </div>
      {view.timeline.length === 0 && <p className="muted">{t("emptyTimeline")}</p>}
      <div className="timeline" data-testid="timeline">
        {view.timeline.map((e, i) => {
          const who = e.kind === "claim" ? view.characters.find((c) => c.id === view.claims.find((k) => k.id === e.source)?.by) : null;
          const isDisproven = e.kind === "claim" && disproven.has(e.source);
          return (
            <div key={`${e.source}-${i}`} className={`tl-item${e.kind === "claim" ? " tl-item--claim" : ""}${isDisproven ? " tl-item--disproven" : ""}`}>
              <span className="tl-time">{e.time}</span>
              <span className="tl-text">{e.kind === "claim" && who ? <><strong>{l(who.name)}:</strong> “{l(e.text)}”</> : l(e.text)}</span>
              {isDisproven && <span className="tag tag--red" style={{ marginInlineStart: "0.6rem" }}>{t("disproven")}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
