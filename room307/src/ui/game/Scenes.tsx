"use client";
import { useState } from "react";
import { useGame } from "./GameClient";
import { useI18n } from "@/ui/i18n";
import { SceneArt } from "@/ui/SceneArt";
import { Icon } from "@/ui/icons";
import type { L } from "@/engine/types";

interface SearchOutcome { locked: boolean; text: L; newEvidence: string[] }

export function Scenes() {
  const { view, act, busy, go, focus } = useGame();
  const { t, l } = useI18n();
  const [current, setCurrent] = useState<string | null>(focus);
  const [result, setResult] = useState<(SearchOutcome & { hotspot: L }) | null>(null);
  const loc = view.locations.find((x) => x.id === current);

  if (!loc) {
    return (
      <section>
        <div className="panel-title"><h2>{t("nav_scenes")}</h2></div>
        <div className="cards">
          {view.locations.map((x) => (
            <button key={x.id} className={`card${x.available ? "" : " card--locked"}`} data-testid={`location-${x.id}`}
              onClick={async () => { if (!x.available) return; if (!x.visited) await act({ type: "visit", location: x.id }); setCurrent(x.id); }}
              aria-disabled={!x.available}>
              <div style={{ position: "relative", aspectRatio: "16/9", overflow: "hidden", marginBottom: "0.6rem", border: "1px solid var(--line)" }}>
                <SceneArt scene={x.scene} />
              </div>
              <h3>{l(x.name)}</h3>
              <p className="muted" style={{ fontSize: "0.88rem", margin: 0 }}>{x.available ? l(x.description) : l(x.lockedText)}</p>
              <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.4rem" }}>
                {!x.available && <span className="tag tag--red">{t("locked")}</span>}
                {x.visited && <span className="tag">{t("visited")}</span>}
                {x.available && <span className="tag tag--amber">{x.hotspots.filter((h) => h.searched).length}/{x.hotspots.length}</span>}
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  async function searchHotspot(h: NonNullable<typeof loc>["hotspots"][number]) {
    const r = await act<SearchOutcome>({ type: "search", location: loc!.id, hotspot: h.id });
    if (r?.outcome) setResult({ ...r.outcome, hotspot: h.label });
  }

  return (
    <section>
      <div className="panel-title">
        <button className="btn btn--ghost btn--small" onClick={() => setCurrent(null)}>← {t("back")}</button>
        <h2>{l(loc.name)}</h2>
      </div>
      <div className="scene" data-testid="scene">
        <SceneArt scene={loc.scene} />
        <div className="rain rain--slow" />
        {loc.hotspots.map((h) => (
          <button key={h.id} className={`hotspot${h.searched ? " hotspot--done" : ""}${h.locked ? " hotspot--locked" : ""}`}
            style={{ left: `${h.x}%`, top: `${h.y}%` }} onClick={() => searchHotspot(h)} disabled={busy}
            aria-label={`${t("search")}: ${l(h.label)}`} data-testid={`hotspot-${h.id}`}>
            <Icon name={h.searched ? "doc" : "scenes"} className="ev-icon" />
            <span>{l(h.label)}</span>
          </button>
        ))}
      </div>
      <p className="scene-desc">{l(loc.description)}</p>
      <div className="hotspot-list">
        {loc.hotspots.map((h) => (
          <button key={h.id} className="chip" onClick={() => searchHotspot(h)} disabled={busy}>
            {h.searched ? "✓ " : h.locked ? "🔒 " : ""}{l(h.label)}
          </button>
        ))}
      </div>
      {result && (
        <div className="modal-back" onClick={() => setResult(null)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} data-testid="search-result">
            <h3>{l(result.hotspot)}</h3>
            <p className="scene-desc" style={{ margin: 0 }}>{l(result.text)}</p>
            {result.newEvidence.length > 0 ? (
              <div style={{ marginTop: "1rem" }}>
                <span className="stamp stamp--in">{t("found")}</span>
                <ul>
                  {result.newEvidence.map((e) => {
                    const ev = view.evidence.find((x) => x.id === e);
                    return <li key={e}><button className="btn btn--ghost" onClick={() => go("evidence", e)}>{ev ? l(ev.name) : e}</button></li>;
                  })}
                </ul>
              </div>
            ) : !result.locked && <p className="muted">{t("nothingNew")}</p>}
            <button className="btn" onClick={() => setResult(null)} data-testid="close-modal">{t("close")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
