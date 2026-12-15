"use client";
import { useState } from "react";
import { useGame } from "./GameClient";
import { useI18n } from "@/ui/i18n";
import type { L } from "@/engine/types";

export function Notebook() {
  const { view, act, busy } = useGame();
  const { t, l } = useI18n();
  const [challenge, setChallenge] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<{ ok: boolean; text?: L } | null>(null);
  const [note, setNote] = useState("");
  const claim = view.claims.find((c) => c.id === challenge);

  async function prove(proof: string) {
    const r = await act<{ ok: boolean; explanation?: L }>({ type: "contradiction", claim: challenge, proof });
    if (r?.outcome) setVerdict({ ok: r.outcome.ok, text: r.outcome.explanation });
  }

  const byPerson = view.characters.map((c) => ({ c, claims: view.claims.filter((k) => k.by === c.id) })).filter((g) => g.claims.length);

  return (
    <section className="notebook">
      <div className="paper" data-testid="testimony">
        <h2>{t("testimony")}</h2>
        {byPerson.length === 0 && <p className="muted">{t("noTestimony")}</p>}
        {byPerson.map(({ c, claims }) => (
          <div key={c.id} style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginBottom: 0 }}>{l(c.name)}</h3>
            {claims.map((k) => (
              <div key={k.id} className={`claim${k.disproven ? " claim--disproven" : ""}`} data-testid={`claim-${k.id}`}>
                <div>
                  {k.time && <span className="file-text" style={{ marginInlineEnd: "0.5rem" }}>{k.time}</span>}
                  <q>{l(k.text)}</q>
                </div>
                {k.disproven
                  ? <span className="stamp" style={{ fontSize: "0.75rem" }}>{t("proven")}</span>
                  : <button className="btn btn--small" onClick={() => { setChallenge(k.id); setVerdict(null); }} data-testid={`challenge-${k.id}`}>{t("challenge")}</button>}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="grid" style={{ alignContent: "start" }}>
        <div className="card">
          <h3>{t("contradictions")} <span className="tag tag--red">{view.contradictions.length}</span></h3>
          {view.contradictions.map((x) => <p key={x.id} style={{ fontSize: "0.9rem" }}>✗ {l(x.explanation)}</p>)}
        </div>
        <div className="card">
          <h3>{t("breakthroughs")}</h3>
          {view.characters.flatMap((c) => c.secrets.map((s) => <p key={s.id} style={{ fontSize: "0.9rem" }}>★ <strong>{l(c.name)}:</strong> {l(s.summary)}</p>))}
        </div>
        <div className="card">
          <h3>{t("myNotes")}</h3>
          <form onSubmit={async (e) => { e.preventDefault(); if (note.trim()) { await act({ type: "note_add", text: note }); setNote(""); } }} style={{ display: "flex", gap: "0.5rem" }}>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePlaceholder")} style={{ flex: 1, minWidth: 0 }} maxLength={1000} dir="auto" data-testid="note-input" />
            <button className="btn btn--small" disabled={busy || !note.trim()}>{t("addNote")}</button>
          </form>
          {view.notes.map((n) => (
            <div key={n.id} className="note" data-testid="note">
              <span dir="auto">{n.text}</span>
              <button className="btn btn--ghost btn--small" onClick={() => act({ type: "note_delete", id: n.id })} aria-label="delete">×</button>
            </div>
          ))}
        </div>
      </div>

      {claim && (
        <div className="modal-back" onClick={() => setChallenge(null)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} data-testid="challenge-modal">
            <p className="muted">{l(view.characters.find((c) => c.id === claim.by)?.name)}</p>
            <h3>“{l(claim.text)}”</h3>
            <p>{t("chooseProof")}</p>
            {verdict && (
              <div className="breakthrough" style={verdict.ok ? {} : { borderColor: "var(--line)", background: "none", color: "var(--paper-dim)" }} data-testid="challenge-verdict">
                {verdict.ok ? <><span className="stamp stamp--in">{t("proven")}</span> {l(verdict.text)}</> : t("notProven")}
              </div>
            )}
            <div className="grid" style={{ gap: "0.4rem", marginTop: "0.8rem" }}>
              {view.evidence.map((e) => (
                <button key={e.id} className="option" disabled={busy || verdict?.ok} onClick={() => prove(e.id)} data-testid={`proof-${e.id}`}>{l(e.name)}</button>
              ))}
              {view.claims.filter((c) => c.id !== claim.id && c.by !== claim.by).map((c) => (
                <button key={c.id} className="option" disabled={busy || verdict?.ok} onClick={() => prove(c.id)} data-testid={`proof-${c.id}`}>
                  <span>{l(view.characters.find((x) => x.id === c.by)?.name)}: “{l(c.text)}”</span>
                </button>
              ))}
            </div>
            <button className="btn" style={{ marginTop: "1rem" }} onClick={() => setChallenge(null)}>{t("close")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
