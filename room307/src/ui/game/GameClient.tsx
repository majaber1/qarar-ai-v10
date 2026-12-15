"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlayerView } from "@/engine/view";
import type { FeedItem } from "@/engine/types";
import { api, ApiError, type ActionResponse } from "@/ui/api";
import { audio } from "@/ui/audio";
import { formatClock, useI18n, type StringKey } from "@/ui/i18n";
import { Icon } from "@/ui/icons";
import { Briefing } from "./Briefing";
import { Scenes } from "./Scenes";
import { Interrogation } from "./Interrogation";
import { EvidenceLocker } from "./Evidence";
import { Board } from "./Board";
import { Timeline } from "./Timeline";
import { Notebook } from "./Notebook";
import { Accuse } from "./Accuse";

export type Panel = "hq" | "scenes" | "talk" | "evidence" | "board" | "timeline" | "notebook" | "accuse";

interface GameCtx {
  view: PlayerView;
  act: <O = Record<string, unknown>>(action: Record<string, unknown>) => Promise<ActionResponse<O> | null>;
  busy: boolean;
  go: (p: Panel, focus?: string) => void;
  focus: string | null;
  seenEvidence: Set<string>;
}
const Ctx = createContext<GameCtx | null>(null);
export const useGame = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("GameCtx missing");
  return c;
};

const NAV: { id: Panel; icon: string; key: StringKey }[] = [
  { id: "hq", icon: "hq", key: "nav_hq" },
  { id: "scenes", icon: "scenes", key: "nav_scenes" },
  { id: "talk", icon: "talk", key: "nav_talk" },
  { id: "evidence", icon: "evidence", key: "nav_evidence" },
  { id: "board", icon: "board", key: "nav_board" },
  { id: "timeline", icon: "timeline", key: "nav_timeline" },
  { id: "notebook", icon: "notebook", key: "nav_notebook" },
  { id: "accuse", icon: "accuse", key: "nav_accuse" },
];

export function GameClient({ id }: { id: string }) {
  const { t, l, locale, setLocale } = useI18n();
  const router = useRouter();
  const [view, setView] = useState<PlayerView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("hq");
  const [focus, setFocus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<FeedItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [seenEvidence, setSeen] = useState<Set<string>>(new Set());
  const seenFeed = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const r = await api.getGame(id);
      seenFeed.current = new Set(r.view.feed.map((f) => f.id));
      setView(r.view);
      setSeen(new Set(r.view.evidence.map((e) => e.id)));
      if (r.view.status === "closed") router.replace(`/game/${id}/report`);
      else if (r.view.briefingSeen) setPanel("scenes");
    } catch (e) {
      setLoadError(e instanceof ApiError && e.status === 404 ? t("notFound") : t("errorGeneric"));
    }
  }, [id, router, t]);

  useEffect(() => {
    void load();
    const pref = audio.loadPreference();
    setSound(pref);
    if (pref) audio.setEnabled(true);
  }, [load]);

  useEffect(() => {
    audio.ambience(panel === "talk" ? "room" : "rain");
  }, [panel]);

  const pushToasts = useCallback((v: PlayerView) => {
    const seen = seenFeed.current ?? new Set<string>();
    const fresh = v.feed.filter((f) => !seen.has(f.id));
    fresh.forEach((f) => seen.add(f.id));
    seenFeed.current = seen;
    if (!fresh.length) return;
    if (fresh.some((f) => f.kind === "secret")) audio.sfx("reveal");
    else if (fresh.some((f) => f.kind === "evidence" || f.kind === "contradiction")) audio.sfx("stamp");
    else audio.sfx("paper");
    setToasts((prev) => [...prev, ...fresh].slice(-3));
    for (const f of fresh) setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== f.id)), 6500);
  }, []);

  const act = useCallback(async <O,>(action: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.act<O>(id, action);
      setView(r.view);
      pushToasts(r.view);
      if (r.view.status === "closed") setTimeout(() => router.push(`/game/${id}/report`), 400);
      return r;
    } catch (e) {
      audio.sfx("error");
      setError(e instanceof ApiError && e.status !== 0 && e.status !== 500 ? e.message : t("offline"));
      return null;
    } finally {
      setBusy(false);
    }
  }, [id, pushToasts, router, t]);

  // Escape closes the topmost dialog (every modal closes when its backdrop is clicked).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const backs = document.querySelectorAll<HTMLElement>(".modal-back");
      const top = backs[backs.length - 1];
      if (top) { e.preventDefault(); top.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = useCallback((p: Panel, f?: string) => {
    audio.sfx("click");
    setPanel(p);
    setFocus(f ?? null);
    if (p === "evidence") setTimeout(() => setSeen(new Set(view?.evidence.map((e) => e.id))), 1500);
    window.scrollTo({ top: 0 });
  }, [view]);

  if (loadError) {
    return (
      <main className="title-screen">
        <div className="title-card">
          <p role="alert">{loadError}</p>
          <div className="title-actions">
            <button className="btn" onClick={load}>{t("retry")}</button>
            <button className="btn btn--ghost" onClick={() => router.push("/")}>{t("home")}</button>
          </div>
        </div>
      </main>
    );
  }
  if (!view) return <main className="title-screen"><p className="file-text typing">{t("loading")}</p></main>;

  const clock = formatClock(view.case.startClock, view.clock, locale);
  const pct = Math.max(0, 100 - (view.clock / view.case.deadline) * 100);
  const newEv = view.evidence.filter((e) => !seenEvidence.has(e.id)).length;

  const nav = (cls: string) => (
    <nav className={cls} aria-label="Investigation">
      {NAV.map((n) => (
        <button key={n.id} className={`navbtn${panel === n.id ? " navbtn--active" : ""}${n.id === "accuse" ? " navbtn--accuse" : ""}`} onClick={() => go(n.id)} data-testid={`nav-${n.id}`} aria-current={panel === n.id ? "page" : undefined}>
          <Icon name={n.icon} />
          <span>{t(n.key)}</span>
          {n.id === "evidence" && newEv > 0 && <span className="badge">{newEv}</span>}
        </button>
      ))}
    </nav>
  );

  return (
    <Ctx.Provider value={{ view, act, busy, go, focus, seenEvidence }}>
      <div className="shell">
        <header className="hud">
          <button className="btn btn--ghost btn--small" onClick={() => router.push("/")} aria-label={t("home")}><Icon name="home" className="ev-icon" /></button>
          <div className="hud__title">{l(view.case.title)}</div>
          <div className="hud__clock" data-testid="clock">
            <span>{t("day")} {locale === "ar" ? String(clock.day).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]) : clock.day} · {clock.time}</span>
            <small>{view.actions} {t("actions")}</small>
          </div>
          <div className="deadline" title={t("deadline")} aria-label={t("deadline")}><div style={{ width: `${pct}%` }} /></div>
          <div className="hud__spacer" />
          <button className="btn btn--small" disabled={busy} data-testid="hint" aria-label={t("hint")} onClick={async () => {
            const r = await act<{ text: { en: string; ar: string } | null }>({ type: "hint" });
            if (r && !r.outcome?.text) setToasts((p) => [...p, { id: `nh${Date.now()}`, at: 0, kind: "hint", text: { en: t("noHint"), ar: t("noHint") } }]);
          }}><Icon name="hint" className="ev-icon" /> <span className="hide-mobile">{t("hint")}</span></button>
          <button className="btn btn--ghost btn--small" aria-label={t("sound")} onClick={() => { const n = !sound; setSound(n); audio.setEnabled(n); }}><Icon name={sound ? "sound" : "mute"} className="ev-icon" /></button>
          <button className="btn btn--ghost btn--small" onClick={() => setLocale(locale === "en" ? "ar" : "en")} data-testid="lang-toggle">{t("language")}</button>
        </header>
        {nav("sidenav")}
        <main className="main">
          {error && (
            <div className="breakthrough" role="alert" data-testid="error-banner" style={{ marginBottom: "1rem", display: "flex", justifyContent: "space-between", gap: "1rem" }}>
              <span>{error}</span>
              <button className="btn btn--small" data-testid="error-retry" onClick={() => { setError(null); void load(); }}>{t("retry")}</button>
            </div>
          )}
          {panel === "hq" && <Briefing />}
          {panel === "scenes" && <Scenes />}
          {panel === "talk" && <Interrogation />}
          {panel === "evidence" && <EvidenceLocker />}
          {panel === "board" && <Board />}
          {panel === "timeline" && <Timeline />}
          {panel === "notebook" && <Notebook />}
          {panel === "accuse" && <Accuse />}
        </main>
        {nav("bottomnav")}
      </div>
      <div className="toasts" aria-live="polite">
        {toasts.map((f) => (
          <div key={f.id} className={`toast toast--${f.kind}`} data-testid="toast">{l(f.text)}</div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
