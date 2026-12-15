"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n, formatClock } from "@/ui/i18n";
import { api } from "@/ui/api";
import { audio } from "@/ui/audio";

type Saved = { id: string; status: string; updatedAt: number; clock: number; evidence: number; score: number | null; correct: boolean | null };

const WINDOWS = Array.from({ length: 70 }, (_, i) => (i === 31 ? "red" : (i * 7919) % 5 === 0 ? "lit" : ""));

export default function Title() {
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [ai, setAi] = useState<{ provider: string; configured: boolean } | null>(null);

  useEffect(() => {
    api.listGames().then((r) => setSaved(r.games)).catch(() => setSaved([]));
    api.meta().then((m) => setAi(m.ai)).catch(() => {});
    setSound(audio.loadPreference());
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      audio.sfx("door");
      const r = await api.newGame();
      router.push(`/game/${r.view.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errorGeneric"));
      setBusy(false);
    }
  }

  return (
    <main className="title-screen">
      <div className="rain" />
      <div className="rain rain--slow" />
      <div className="hotel-windows" aria-hidden>{WINDOWS.map((c, i) => <span key={i} className={c} />)}</div>
      <div className="hotel-silhouette" aria-hidden />
      <div className="title-card">
        <h1 className="title-neon">
          <small>{locale === "ar" ? "لغز من خليج المرسى" : "A MARSA BAY MYSTERY"}</small>
          {locale === "ar" ? "الغرفة ٣٠٧" : "ROOM 307"}
        </h1>
        <p className="title-tagline">
          {locale === "ar"
            ? "كل من في فندق الزعفران الكبير كان لديه سبب ليكذب. واحد فقط كان لديه سبب ليقتل."
            : "Everyone in the Saffron Grand had a reason to lie. Only one had a reason to kill."}
        </p>
        <div className="title-actions">
          <button className="btn btn--primary" onClick={start} disabled={busy} data-testid="new-game">
            {busy ? t("loading") : t("newInvestigation")}
          </button>
          {error && <p role="alert" className="tag tag--red">{error}</p>}
        </div>
        {saved && saved.length > 0 && (
          <section aria-label={t("savedCases")}>
            <h3 className="muted">{t("savedCases")}</h3>
            <div className="saved-list">
              {saved.slice(0, 5).map((g) => {
                const c = formatClock(8 * 60, g.clock, locale);
                return (
                  <div key={g.id} className="saved-item" data-testid="saved-game">
                    <div>
                      <div className="file-text">#{g.id.slice(0, 8).toUpperCase()}</div>
                      <small className="muted">
                        {t("day")} {c.day} · {c.time} · {g.evidence} {t("nav_evidence").toLowerCase()}
                        {g.status === "closed" && ` · ${t("score")} ${g.score}`}
                      </small>
                    </div>
                    <button className="btn btn--small" onClick={() => router.push(g.status === "closed" ? `/game/${g.id}/report` : `/game/${g.id}`)}>
                      {g.status === "closed" ? t("viewReport") : t("continueInvestigation")}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        <div className="title-footer">
          <button className="btn btn--ghost" onClick={() => setLocale(locale === "en" ? "ar" : "en")} data-testid="lang-toggle">{t("language")}</button>
          <button className="btn btn--ghost" onClick={() => { const n = !sound; setSound(n); audio.setEnabled(n); }}>
            {t("sound")}: {sound ? t("on") : t("off")}
          </button>
          {ai && <span className="tag tag--steel" title={ai.provider}>{ai.configured ? `${t("aiMode")}: ${ai.provider}` : t("classicMode")}</span>}
        </div>
      </div>
    </main>
  );
}
