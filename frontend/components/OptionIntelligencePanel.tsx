'use client';
import { useState } from 'react';
import { api, DetectedOption, QCase } from '@/lib/api';
import { useLang } from './LanguageProvider';

const TYPE_BADGE: Record<string, [string, string, string]> = {
  CONCRETE_OPTION: ['bg-emerald-500/15 text-emerald-300 border-emerald-500/30', 'مكتشف من الأدلة', 'From evidence'],
  STRATEGIC_OPTION: ['bg-sky-500/15 text-sky-300 border-sky-500/30', 'نمط استراتيجي', 'Strategic pattern'],
  AI_SUGGESTED_HYPOTHETICAL: ['bg-amber-500/15 text-amber-300 border-amber-500/30', 'اقتراح افتراضي من الذكاء الاصطناعي', 'AI hypothetical'],
};

export default function OptionIntelligencePanel({ x, onAccepted }: { x: QCase; onAccepted: (updated: QCase) => void }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [detected, setDetected] = useState<{ concrete_options: DetectedOption[]; strategic_options: DetectedOption[]; hypothetical_options: DetectedOption[] } | null>(null);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});

  async function detect() {
    setBusy(true);
    setError('');
    try {
      const result = await api.detectOptions(String(x.id), true);
      setDetected(result);
      const initial: Record<string, boolean> = {};
      [...result.concrete_options, ...result.strategic_options].forEach(o => { initial[o.id] = true; });
      result.hypothetical_options.forEach(o => { initial[o.id] = false; });
      setConfirmed(initial);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  const all = detected ? [...detected.concrete_options, ...detected.strategic_options, ...detected.hypothetical_options] : [];

  async function acceptSelected() {
    const chosen = all.filter(o => confirmed[o.id]);
    if (!chosen.length) return;
    setBusy(true);
    setError('');
    try {
      const updated = await api.update(String(x.id), {
        options: chosen.map(o => ({
          id: o.id,
          title: (lang === 'ar' && o.label_ar) ? o.label_ar : o.label,
          description: (lang === 'ar' && o.description_ar) ? o.description_ar : (o.description || ''),
          benefits: [],
          risks: o.type === 'AI_SUGGESTED_HYPOTHETICAL' ? [t('بديل افتراضي يحتاج تحققًا قبل الاعتماد النهائي', 'Hypothetical alternative — needs verification before final approval')] : [],
          conditions: [],
          criterion_scores: {},
        })),
      });
      onAccepted(updated);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  if (x.options && x.options.length > 0) return null;

  return (
    <section className="card qualityPanel space-y-4">
      <div className="panelHeading">
        <div>
          <span className="kicker">{t('اكتشاف البدائل', 'Option Intelligence')}</span>
          <h2>{t('لا توجد بدائل مضافة لهذه الحالة بعد', 'No alternatives have been added to this case yet')}</h2>
        </div>
        <span className="badge">{t('ذكاء البدائل', 'Option Intelligence')}</span>
      </div>

      {error && <div className="inlineError p-3 rounded-lg bg-red-950/40 border border-red-500/40 text-red-200 text-xs font-semibold">{error}</div>}

      {!detected && (
        <div className="space-y-3">
          <p className="text-sm text-white/70">
            {t('يبحث قرار عن أسماء منتجات/موردين فعلية داخل الأدلة المرفوعة، ويضيف أنماطًا استراتيجية عامة، ويقترح بدائل افتراضية تحتاج تأكيدك — دون اختلاق أي اسم منتج حقيقي.', "Qarar looks for real product/vendor names inside your uploaded evidence, adds generic strategic patterns, and proposes hypothetical alternatives that need your confirmation — never inventing a real product name.")}
          </p>
          <button className="btn primary" disabled={busy} onClick={detect}>
            {busy ? t('جارٍ الاكتشاف...', 'Detecting...') : t('اكتشاف/اقتراح البدائل', 'Detect / suggest alternatives')}
          </button>
        </div>
      )}

      {detected && (
        <div className="space-y-4">
          <p className="text-sm font-bold text-white">
            {t(`وجد/اقترح قرار ${all.length} بديلًا محتملًا.`, `Qarar found/suggests ${all.length} alternatives.`)}
          </p>
          <div className="grid gap-2">
            {all.map(o => {
              const badge = TYPE_BADGE[o.type];
              return (
                <label key={o.id} className="p-3 rounded-lg border border-white/10 bg-white/5 flex items-start gap-3 text-xs cursor-pointer">
                  <input type="checkbox" className="mt-1" checked={!!confirmed[o.id]} onChange={e => setConfirmed(c => ({ ...c, [o.id]: e.target.checked }))} />
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-white">{(lang === 'ar' && o.label_ar) ? o.label_ar : o.label}</b>
                      <span className={`px-1.5 py-0.5 rounded-full border font-bold ${badge[0]}`}>{lang === 'ar' ? badge[1] : badge[2]}</span>
                      {o.type === 'AI_SUGGESTED_HYPOTHETICAL' && (
                        <span className="px-1.5 py-0.5 rounded-full border border-red-500/30 bg-red-500/10 text-red-300 font-bold">{t('يتطلب تأكيدًا', 'Requires confirmation')}</span>
                      )}
                    </div>
                    {o.description && <p className="text-white/60">{(lang === 'ar' && o.description_ar) ? o.description_ar : o.description}</p>}
                    {o.source_files?.length ? (
                      <p className="text-white/40 font-mono">{t('المصدر', 'Source')}: {o.source_files.join(', ')}</p>
                    ) : null}
                  </div>
                </label>
              );
            })}
            {!all.length && <p className="text-xs text-white/50">{t('لم يُعثر على بدائل — أضف الأدلة أولًا أو أضف بديلًا يدويًا.', 'No alternatives found — upload evidence first, or add one manually.')}</p>}
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
            <button className="btn primary" disabled={busy || !all.some(o => confirmed[o.id])} onClick={acceptSelected}>{t('اعتماد البدائل المحددة', 'Accept Alternatives')}</button>
            <button className="btn soft" disabled={busy} onClick={detect}>{t('إعادة الاكتشاف', 'Re-detect')}</button>
          </div>
        </div>
      )}
    </section>
  );
}
