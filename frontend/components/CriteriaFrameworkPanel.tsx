'use client';
import { useEffect, useState } from 'react';
import { api, CriteriaFrameworkVersion, DecisionClassification, FrameworkCriterion, QCase } from '@/lib/api';
import { useLang } from './LanguageProvider';

const PRIORITY_COLOR: Record<string, string> = {
  CRITICAL: 'bg-red-500/20 text-red-300 border-red-500/40',
  HIGH: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  MEDIUM: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  LOW: 'bg-white/10 text-white/60 border-white/20',
};

const PROFILES = ['balanced', 'compliance_first', 'cost_optimized', 'speed_to_market', 'risk_averse'];
const PROFILE_LABEL: Record<string, [string, string]> = {
  balanced: ['متوازن', 'Balanced'],
  compliance_first: ['الامتثال أولًا', 'Compliance-first'],
  cost_optimized: ['أقل تكلفة', 'Cost-optimized'],
  speed_to_market: ['أسرع تنفيذ', 'Speed-to-market'],
  risk_averse: ['حذر من المخاطر', 'Risk-averse'],
};

export default function CriteriaFrameworkPanel({ x, onAccepted }: { x: QCase; onAccepted: (updated: QCase) => void }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [classification, setClassification] = useState<DecisionClassification | null>(null);
  const [version, setVersion] = useState<CriteriaFrameworkVersion | null>(null);
  const [profile, setProfile] = useState('balanced');
  const [decisionTypes, setDecisionTypes] = useState<{ key: string; name_ar: string; name_en: string }[]>([]);
  const [overrideType, setOverrideType] = useState('');
  const [showWhy, setShowWhy] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [draftCriteria, setDraftCriteria] = useState<FrameworkCriterion[]>([]);

  useEffect(() => {
    api.decisionTypes().then(setDecisionTypes).catch(() => {});
  }, []);

  async function classifyAndCompile(decisionTypeOverride?: string) {
    setBusy(true);
    setError('');
    try {
      const c = await api.classifyCase(String(x.id));
      setClassification(c);
      const v = await api.compileFramework(String(x.id), {
        profile,
        decision_type_override: decisionTypeOverride || undefined,
      });
      setVersion(v);
      setCustomizing(false);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (!version) return;
    setBusy(true);
    setError('');
    try {
      await api.acceptFramework(String(x.id), version.id);
      const fresh = await api.get(String(x.id));
      onAccepted(fresh);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  function startCustomize() {
    setDraftCriteria(version?.criteria || []);
    setCustomizing(true);
  }

  function toggleCriterion(key: string) {
    setDraftCriteria(current => {
      const exists = current.some(c => c.key === key);
      if (exists) return current.filter(c => c.key !== key);
      const source = version?.criteria.find(c => c.key === key);
      return source ? [...current, source] : current;
    });
  }

  async function saveCustomization() {
    const reason = window.prompt(t('سبب التخصيص (يلزم 3 أحرف على الأقل)', 'Reason for customizing (min 3 characters)'));
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError('');
    try {
      const v = await api.customizeFramework(String(x.id), { criteria: draftCriteria, reason: reason.trim(), weight_profile: profile });
      setVersion(v);
      setCustomizing(false);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  if (x.scoring_criteria && x.scoring_criteria.length > 0) return null;

  return (
    <section className="card qualityPanel space-y-4">
      <div className="panelHeading">
        <div>
          <span className="kicker">{t('إطار المعايير المحكوم', 'Governed Criteria Framework')}</span>
          <h2>{t('لم يُعتمد إطار معايير لهذه الحالة بعد', 'No criteria framework has been accepted for this case yet')}</h2>
        </div>
        <span className="badge">{t('ذكاء المعايير', 'Criteria Intelligence')}</span>
      </div>

      {error && <div className="inlineError p-3 rounded-lg bg-red-950/40 border border-red-500/40 text-red-200 text-xs font-semibold">{error}</div>}

      {!version && (
        <div className="space-y-3">
          <p className="text-sm text-white/70">
            {t('يقوم قرار بتصنيف نوع القرار وتجميع إطار معايير محكوم من الكتالوج المعتمد — دون تدخل يدوي.', 'Qarar classifies the decision type and compiles a governed criteria framework from the approved catalog — no manual authoring required.')}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select className="text-xs" value={profile} onChange={e => setProfile(e.target.value)}>
              {PROFILES.map(p => <option key={p} value={p}>{lang === 'ar' ? PROFILE_LABEL[p][0] : PROFILE_LABEL[p][1]}</option>)}
            </select>
            <button className="btn primary" disabled={busy} onClick={() => classifyAndCompile()}>
              {busy ? t('جارٍ التصنيف والتجميع...', 'Classifying & compiling...') : t('تصنيف القرار وتجميع الإطار', 'Classify decision & compile framework')}
            </button>
          </div>
        </div>
      )}

      {classification && version && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center gap-2 text-xs">
            <span className="badge blue">{lang === 'ar' ? classification.decision_type_label_ar : classification.decision_type_label_en}</span>
            <span className="text-white/50">{t('الثقة', 'confidence')}: {classification.type_confidence}</span>
            {classification.jurisdiction && <span className="badge">{classification.jurisdiction}</span>}
            {classification.personal_data_detected && <span className="badge gold">{t('بيانات شخصية محتملة', 'Personal data likely')}</span>}
            <span className="text-white/40">·</span>
            <label className="flex items-center gap-1.5">
              <span className="text-white/60">{t('ليس هذا التصنيف الصحيح؟', 'Not the right classification?')}</span>
              <select className="text-xs" value={overrideType} onChange={e => { setOverrideType(e.target.value); if (e.target.value) classifyAndCompile(e.target.value); }}>
                <option value="">{t('اختر يدويًا...', 'Choose manually...')}</option>
                {decisionTypes.map(d => <option key={d.key} value={d.key}>{lang === 'ar' ? d.name_ar : d.name_en}</option>)}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-bold text-white">
              {t(`يقترح قرار ${version.criteria.length} معايير لهذا القرار.`, `Qarar recommends ${version.criteria.length} criteria for this decision.`)}
            </p>
            <div className="grid gap-2">
              {(customizing ? version.criteria : version.criteria).map(c => {
                const included = !customizing || draftCriteria.some(d => d.key === c.key);
                const locked = c.authority === 'REQUIRED_LOCKED';
                return (
                  <div key={c.key} className={`p-3 rounded-lg border flex items-start gap-3 text-xs ${included ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5 opacity-40'}`}>
                    {customizing && (
                      <input type="checkbox" className="mt-1" checked={included} disabled={locked} onChange={() => toggleCriterion(c.key)} />
                    )}
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <b className="text-white">{lang === 'ar' ? c.name : (c.name_en || c.name)}</b>
                        <span className={`px-1.5 py-0.5 rounded-full border font-bold ${PRIORITY_COLOR[c.recommended_priority] || ''}`}>{c.recommended_priority}</span>
                        <span className="px-1.5 py-0.5 rounded-full border border-white/20 text-white/60">{c.origin === 'POLICY_BINDING' ? t('مصدر تنظيمي', 'Regulatory source') : t('كتالوج قرار', 'Qarar catalog')}</span>
                        {locked && <span className="px-1.5 py-0.5 rounded-full border border-red-500/40 bg-red-500/10 text-red-300 font-bold">🔒 {t('مقفل', 'Locked')}</span>}
                        {c.is_gate && <span className="px-1.5 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-bold">🛡️ {t('بوابة', 'Gate')}</span>}
                        <span className="text-white/40 font-mono">{Math.round((c.final_weight || c.weight || 0) * 100)}%</span>
                      </div>
                      {showWhy && (
                        <p className="text-white/60">{lang === 'ar' ? c.reason : (c.reason_en || c.reason)}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {version.validation?.some(v => v.level === 'warning') && (
              <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-500/30 text-[11px] text-amber-200 space-y-1">
                {version.validation.filter(v => v.level === 'warning').map((v, i) => (
                  <p key={i}>{lang === 'ar' ? v.message_ar : v.message_en}</p>
                ))}
              </div>
            )}
          </div>

          {!customizing ? (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              <button className="btn primary" disabled={busy} onClick={accept}>{t('اعتماد الإطار المقترح', 'Accept Recommended Framework')}</button>
              <button className="btn secondary" disabled={busy} onClick={startCustomize}>{t('تخصيص', 'Customize')}</button>
              <button className="btn soft" onClick={() => setShowWhy(v => !v)}>{showWhy ? t('إخفاء الأسباب', 'Hide reasons') : t('لماذا هذه المعايير؟', 'Why these criteria?')}</button>
              <button className="btn soft" disabled={busy} onClick={() => classifyAndCompile(overrideType || undefined)}>{t('إعادة التوليد', 'Regenerate')}</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              <button className="btn primary" disabled={busy || draftCriteria.length < 4} onClick={saveCustomization}>{t('حفظ التخصيص كنسخة جديدة', 'Save customization as new version')}</button>
              <button className="btn soft" onClick={() => setCustomizing(false)}>{t('إلغاء', 'Cancel')}</button>
              {draftCriteria.length < 4 && <span className="text-[11px] text-red-300">{t('يلزم 4 معايير على الأقل', 'At least 4 criteria required')}</span>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
