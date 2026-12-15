"use client";
import { useState } from "react";
import { useGame } from "./GameClient";
import { useI18n } from "@/ui/i18n";
import { Portrait } from "@/ui/Portrait";
import { audio } from "@/ui/audio";

export function Accuse() {
  const { view, act, busy } = useGame();
  const { t, l } = useI18n();
  const [suspect, setSuspect] = useState<string | null>(null);
  const [motive, setMotive] = useState<string | null>(null);
  const [method, setMethod] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const suspects = view.characters.filter((c) => c.role === "suspect");
  const ready = suspect && motive && method && evidence.length > 0;

  const toggle = (id: string) => setEvidence((e) => (e.includes(id) ? e.filter((x) => x !== id) : e.length >= 6 ? e : [...e, id]));

  return (
    <section className="grid" style={{ gap: "1.6rem" }}>
      <div className="panel-title"><h2>{t("accuseTitle")}</h2><span className="tag tag--red">{t("accuseWarn")}</span></div>
      <div>
        <h3>1 · {t("who")}</h3>
        <div className="accuse-suspects">
          {suspects.map((c) => (
            <button key={c.id} className="choice" aria-pressed={suspect === c.id} onClick={() => setSuspect(c.id)} data-testid={`accuse-${c.id}`}>
              <Portrait spec={c.portrait} mood={c.mood} size={110} label={l(c.name)} />
              <span className="person__name" style={{ fontSize: "0.95rem" }}>{l(c.name)}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3>2 · {t("why")}</h3>
        <div className="grid" style={{ gap: "0.4rem" }}>
          {view.motives.map((m) => <button key={m.id} className="option" aria-pressed={motive === m.id} onClick={() => setMotive(m.id)} data-testid={`motive-${m.id}`}>{l(m.label)}</button>)}
        </div>
      </div>
      <div>
        <h3>3 · {t("how")}</h3>
        <div className="grid" style={{ gap: "0.4rem" }}>
          {view.methods.map((m) => <button key={m.id} className="option" aria-pressed={method === m.id} onClick={() => setMethod(m.id)} data-testid={`method-${m.id}`}>{l(m.label)}</button>)}
        </div>
      </div>
      <div>
        <h3>4 · {t("proof")} <span className="tag">{evidence.length}/6</span></h3>
        <div className="evidence-grid">
          {view.evidence.map((e) => (
            <button key={e.id} className="option" aria-pressed={evidence.includes(e.id)} onClick={() => toggle(e.id)} data-testid={`cite-${e.id}`}>{l(e.name)}</button>
          ))}
        </div>
      </div>
      {!ready && <p className="muted">{t("incomplete")}</p>}
      <div><button className="btn btn--danger" disabled={!ready || busy} onClick={() => setConfirming(true)} data-testid="accuse-submit">{t("submitAccusation")}</button></div>
      {confirming && (
        <div className="modal-back">
          <div className="modal" role="alertdialog" aria-modal="true">
            <h3>{t("confirmAccusation")}</h3>
            <p>{l(suspects.find((s) => s.id === suspect)?.name)} — {l(view.motives.find((m) => m.id === motive)?.label)}</p>
            <div style={{ display: "flex", gap: "0.6rem" }}>
              <button className="btn btn--danger" disabled={busy} data-testid="accuse-confirm" onClick={async () => {
                audio.sfx("verdict");
                await act({ type: "accuse", accusation: { suspect, motive, method, evidence } });
                setConfirming(false);
              }}>{t("confirm")}</button>
              <button className="btn" onClick={() => setConfirming(false)}>{t("cancel")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
