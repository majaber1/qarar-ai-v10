"use client";
import { useState } from "react";
import { useGame } from "./GameClient";
import { formatClock, useI18n, type StringKey } from "@/ui/i18n";
import { Icon } from "@/ui/icons";

const CATS = ["physical", "document", "digital", "forensic", "testimony", "photo"] as const;

export function EvidenceLocker() {
  const { view, act, busy, focus, seenEvidence } = useGame();
  const { t, l, locale } = useI18n();
  const [cat, setCat] = useState<string>("all");
  const [open, setOpen] = useState<string | null>(focus);
  const ev = view.evidence.find((e) => e.id === open);
  const list = view.evidence.filter((e) => cat === "all" || e.category === cat);
  const pending = view.evidence.filter((e) => e.lab?.status === "pending");

  return (
    <section>
      <div className="panel-title">
        <h2>{t("nav_evidence")}</h2>
        <span className="muted">{view.evidence.length}</span>
        {pending.length > 0 && (
          <button className="btn btn--small" disabled={busy} onClick={() => act({ type: "wait" })} data-testid="wait-lab">
            <Icon name="clock" className="ev-icon" /> {t("waitLab")} ({pending.length})
          </button>
        )}
      </div>
      <div className="filters" role="toolbar">
        {["all", ...CATS].map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === "all" ? t("all") : t(`cat_${c}` as StringKey)}</button>
        ))}
      </div>
      {view.evidence.length === 0 && <p className="muted">{t("noEvidence")}</p>}
      <div className="evidence-grid">
        {list.map((e) => (
          <button key={e.id} className={`ev-card${seenEvidence.has(e.id) ? "" : " ev-card--new"}`} onClick={() => setOpen(e.id)} data-testid={`evidence-${e.id}`}>
            <Icon name={e.icon} className="ev-icon" />
            <h4>{l(e.name)}</h4>
            <small className="muted">{t(`cat_${e.category}` as StringKey)}{e.time ? ` · ${e.time}` : ""}</small>
            {e.lab?.status === "pending" && <span className="tag tag--green">{t("labPending")} {formatClock(view.case.startClock, e.lab.readyAt!, locale).time}</span>}
            {e.lab?.status === "done" && <span className="tag tag--green">✓ {t("labDone")}</span>}
          </button>
        ))}
      </div>
      {ev && (
        <div className="modal-back" onClick={() => setOpen(null)}>
          <div className="modal paper" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} data-testid="evidence-modal">
            <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
              <Icon name={ev.icon} className="ev-icon" />
              <div>
                <h2 style={{ margin: 0 }}>{l(ev.name)}</h2>
                <small className="muted">{t(`cat_${ev.category}` as StringKey)}{ev.time ? ` · ${ev.time}` : ""}</small>
              </div>
            </div>
            <p className="file-text" style={{ lineHeight: 1.8 }}>{l(ev.description)}</p>
            {ev.detail && (
              <>
                <h3>{t("closerLook")}</h3>
                <p className="file-text" style={{ lineHeight: 1.8 }} data-testid="evidence-detail">{l(ev.detail)}</p>
              </>
            )}
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
              {!ev.examined && <button className="btn" disabled={busy} onClick={() => act({ type: "examine", evidence: ev.id })} data-testid="examine">{t("examine")}</button>}
              {ev.lab?.status === "available" && <button className="btn btn--primary" disabled={busy} onClick={() => act({ type: "forensics", evidence: ev.id })} data-testid="send-lab">{t("sendLab")}: {l(ev.lab.label)}</button>}
              <button className="btn btn--ghost" onClick={() => setOpen(null)}>{t("close")}</button>
            </div>
            {ev.lab?.status === "pending" && (
              <div className="lab">
                {t("labPending")} {formatClock(view.case.startClock, ev.lab.readyAt!, locale).time}
                <button className="btn btn--small" style={{ marginInlineStart: "0.6rem" }} disabled={busy} onClick={() => act({ type: "wait" })}>{t("waitLab")}</button>
              </div>
            )}
            {ev.lab?.status === "done" && <div className="lab"><strong>{t("labDone")} — {l(ev.lab.label)}:</strong> {l(ev.lab.result)}</div>}
          </div>
        </div>
      )}
    </section>
  );
}
