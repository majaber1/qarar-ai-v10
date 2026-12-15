"use client";
import { useEffect, useRef, useState } from "react";
import { useGame } from "./GameClient";
import { useI18n, type StringKey } from "@/ui/i18n";
import { Portrait } from "@/ui/Portrait";
import { api } from "@/ui/api";
import { audio } from "@/ui/audio";
import type { L, Mood, TranscriptMessage } from "@/engine/types";
import type { ViewCharacter } from "@/engine/view";

interface TurnResult {
  mood: Mood;
  tell?: L;
  revealedSecret?: { id: string; summary: L };
  contradictionHint: boolean;
  ai: boolean;
}

function Meter({ label, value, kind }: { label: string; value: number; kind: string }) {
  return (
    <div className={`meter meter--${kind}`}>
      <span>{label}</span>
      <div className="meter__bar" aria-label={`${label} ${value}/4`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i <= value ? "on" : ""} />)}</div>
    </div>
  );
}

function useTypewriter(text: string, active: boolean) {
  const [shown, setShown] = useState(active ? "" : text);
  useEffect(() => {
    if (!active) { setShown(text); return; }
    let i = 0;
    setShown("");
    const step = Math.max(1, Math.round(text.length / 140));
    const id = setInterval(() => {
      i += step;
      if (i % 6 === 0) audio.sfx("type");
      setShown(text.slice(0, i));
      if (i >= text.length) clearInterval(id);
    }, 18);
    return () => clearInterval(id);
  }, [text, active]);
  return shown;
}

function CharacterLine({ m, ch, animate, onDone }: { m: TranscriptMessage; ch: ViewCharacter; animate: boolean; onDone?: () => void }) {
  const { l, t } = useI18n();
  const full = m.raw ?? l(m.text);
  const shown = useTypewriter(full, animate);
  const done = shown.length >= full.length;
  useEffect(() => { if (done) onDone?.(); }, [done, onDone]);
  return (
    <div className="line line--character" data-testid="reply">
      <span className="speaker">{l(ch.name)}{m.ai && <span className="ai-mark" title="AI-rendered">◆</span>}</span>
      <span className={`said${done ? "" : " typing"}`}>{shown}</span>
      {m.tell && done && <span className="tell">{t("tell")}: {l(m.tell)}</span>}
    </div>
  );
}

export function Interrogation() {
  const { view, act, busy, focus, go } = useGame();
  const { t, l, locale } = useI18n();
  const [who, setWho] = useState<string | null>(focus && view.characters.some((c) => c.id === focus) ? focus : null);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [animId, setAnimId] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [input, setInput] = useState("");
  const [showEvidence, setShowEvidence] = useState(false);
  const [last, setLast] = useState<TurnResult | null>(null);
  const [loadingT, setLoadingT] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const ch = view.characters.find((c) => c.id === who);

  useEffect(() => {
    if (!who) return;
    setLoadingT(true);
    setLast(null);
    api.transcript(view.id, who).then((r) => setMessages(r.messages)).catch(() => setMessages([])).finally(() => setLoadingT(false));
    audio.sfx("door");
  }, [who, view.id]);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [messages, animId]);
  useEffect(() => {
    audio.heartbeat(!!ch && ch.stressBand >= 3, ch && ch.stressBand >= 4 ? 110 : 80);
    return () => audio.heartbeat(false);
  }, [ch?.stressBand, ch]);

  if (!ch) {
    const groups: { key: StringKey; role: string }[] = [{ key: "suspects", role: "suspect" }, { key: "witnesses", role: "witness" }, { key: "experts", role: "expert" }];
    return (
      <section>
        <div className="panel-title"><h2>{t("nav_talk")}</h2><span className="muted">{t("chooseSomeone")}</span></div>
        {groups.map((g) => {
          const list = view.characters.filter((c) => c.role === g.role);
          if (!list.length) return null;
          return (
            <div key={g.role} style={{ marginBottom: "1.6rem" }}>
              <h3>{t(g.key)}</h3>
              <div className="people">
                {list.map((c) => (
                  <button key={c.id} className="card person" onClick={() => setWho(c.id)} data-testid={`person-${c.id}`}>
                    <Portrait spec={c.portrait} mood={c.mood} size={130} label={l(c.name)} />
                    <span className="person__name">{l(c.name)}</span>
                    <small className="muted">{l(c.occupation)}</small>
                    {c.secrets.length > 0 && <span className="tag tag--red">{c.secrets.length} ★</span>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    );
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    const r = await act<TurnResult>({ type: "ask", character: ch!.id, text: q, lang: locale });
    if (r?.messages) {
      setMessages((m) => [...m, ...r.messages!]);
      setAnimId(r.messages[1].id);
      setSpeaking(true);
      setLast(r.outcome ?? null);
    }
  }

  async function presentEv(evId: string) {
    setShowEvidence(false);
    const r = await act<TurnResult>({ type: "present", character: ch!.id, evidence: evId, lang: locale });
    if (r?.messages) {
      audio.sfx("paper");
      setMessages((m) => [...m, ...r.messages!]);
      setAnimId(r.messages[1].id);
      setSpeaking(true);
      setLast(r.outcome ?? null);
    }
  }

  const characterTopics = view.topics.filter((tp) => tp.id !== `p_${ch.id}`);

  return (
    <section className="room" data-testid="interrogation-room">
      <div className="room__stage">
        <div className="room__portrait">
          <Portrait spec={ch.portrait} mood={ch.mood} tell={!!last?.tell} speaking={speaking} size={360} label={l(ch.name)} />
          <div className="room__lamp" />
          <div className="room__glass" />
        </div>
        <div>
          <h2 style={{ margin: 0 }}>{l(ch.name)}</h2>
          <p className="muted" style={{ margin: "0 0 0.4rem" }}>{ch.age} · {l(ch.occupation)}</p>
          <div className="meters">
            <div><span className="muted">{t("mood")}: </span><strong data-testid="mood">{t(`mood_${ch.mood}` as StringKey)}</strong></div>
            {ch.role !== "expert" && <Meter label={t("stress")} value={ch.stressBand} kind="stress" />}
            {ch.role !== "expert" && <Meter label={t("trust")} value={ch.trustBand} kind="trust" />}
          </div>
          <details style={{ marginTop: "0.6rem" }}>
            <summary className="muted">{locale === "ar" ? "الملف" : "Dossier"}</summary>
            <p style={{ fontSize: "0.9rem" }}>{l(ch.bio)}</p>
          </details>
          {ch.secrets.length > 0 && (
            <div style={{ marginTop: "0.6rem" }}>
              {ch.secrets.map((s) => <div key={s.id} className="breakthrough" style={{ marginBottom: "0.4rem" }}>★ {l(s.summary)}</div>)}
            </div>
          )}
          <button className="btn btn--ghost btn--small" style={{ marginTop: "0.6rem" }} onClick={() => { setWho(null); setMessages([]); audio.heartbeat(false); }}>{t("endInterview")}</button>
        </div>
      </div>

      <div>
        <div className="transcript" ref={scroller} data-testid="transcript" aria-live="polite">
          {loadingT && <p className="muted typing">{t("loading")}</p>}
          {!loadingT && messages.length === 0 && <p className="muted">{t("noTranscript")}</p>}
          {messages.map((m) =>
            m.speaker === "detective" ? (
              <div key={m.id} className="line line--detective">
                {m.evidence ? <span className="evidence-slide"><span className="flip-rtl" aria-hidden="true">⟶</span> {l(m.text)}</span> : m.raw}
              </div>
            ) : (
              <CharacterLine key={m.id} m={m} ch={ch} animate={m.id === animId} onDone={m.id === animId ? () => setSpeaking(false) : undefined} />
            ),
          )}
          {busy && <div className="line line--character"><span className="speaker">{l(ch.name)}</span><span className="said typing" /></div>}
          {last?.revealedSecret && <div className="breakthrough" data-testid="breakthrough">★ {t("secretRevealed")}: {l(last.revealedSecret.summary)}</div>}
          {last?.contradictionHint && (
            <div className="breakthrough" style={{ borderColor: "var(--steel)", color: "#cfe0f0" }}>
              {t("contradictionHint")} <button className="btn btn--small" onClick={() => go("notebook")}>{t("nav_notebook")}</button>
            </div>
          )}
        </div>
        <form className="ask" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("askPlaceholder")} maxLength={400} aria-label={t("askPlaceholder")} data-testid="ask-input" disabled={busy} dir="auto" />
          <button className="btn btn--primary" disabled={busy || !input.trim()} data-testid="ask-send">{t("ask")}</button>
          <button type="button" className="btn" onClick={() => setShowEvidence((s) => !s)} disabled={busy || view.evidence.length === 0} data-testid="present-open">{t("presentEvidence")}</button>
        </form>
        <details open style={{ marginTop: "0.4rem" }}>
          <summary className="muted" style={{ fontSize: "0.85rem" }}>{t("topics")}</summary>
          <div className="topic-chips">
            {characterTopics.map((tp) => (
              <button key={tp.id} className="chip" disabled={busy} onClick={() => send(l(tp.label) + (locale === "ar" ? "؟" : "?"))} data-testid={`topic-${tp.id}`}>{l(tp.label)}</button>
            ))}
          </div>
        </details>
      </div>

      {showEvidence && (
        <div className="modal-back" onClick={() => setShowEvidence(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{t("presentEvidence")}</h3>
            <div className="evidence-grid">
              {view.evidence.map((e) => (
                <button key={e.id} className="ev-card" onClick={() => presentEv(e.id)} data-testid={`present-${e.id}`}>
                  <h4>{l(e.name)}</h4>
                  <small className="muted">{ch.shown.includes(e.id) ? "✓ " : ""}{t(`cat_${e.category}` as StringKey)}</small>
                </button>
              ))}
            </div>
            <button className="btn" style={{ marginTop: "1rem" }} onClick={() => setShowEvidence(false)}>{t("close")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
