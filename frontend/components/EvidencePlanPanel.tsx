'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, EvidencePlanItem, QCase } from '@/lib/api';
import { useLang } from './LanguageProvider';

const COVERAGE_STYLE: Record<string, [string, string, string]> = {
  sufficient: ['bg-emerald-500/15 text-emerald-300 border-emerald-500/30', 'كافٍ', 'Sufficient'],
  thin: ['bg-amber-500/15 text-amber-300 border-amber-500/30', 'ضعيف', 'Thin'],
  missing: ['bg-red-500/15 text-red-300 border-red-500/30', 'مفقود', 'Missing'],
};

export default function EvidencePlanPanel({ x }: { x: QCase }) {
  const { t, lang } = useLang();
  const [plan, setPlan] = useState<EvidencePlanItem[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.evidencePlan(String(x.id)).then(r => { if (active) setPlan(r.plan); }).catch(e => { if (active) setError(e?.message || String(e)); });
    return () => { active = false; };
  }, [x.id, x.scoring_criteria]);

  if (error || !plan || plan.length === 0) return null;
  const missingCount = plan.filter(p => p.coverage === 'missing').length;

  return (
    <section className="card qualityPanel space-y-3">
      <div className="panelHeading">
        <div>
          <span className="kicker">{t('خطة الأدلة', 'Evidence Plan')}</span>
          <h2>{t('ما الذي ما زال مطلوبًا لإثبات هذا القرار؟', 'What is still required to substantiate this decision?')}</h2>
        </div>
        {missingCount > 0 && <span className="badge gold">{missingCount} {t('مفقود', 'missing')}</span>}
      </div>
      <div className="grid gap-2">
        {plan.map(item => {
          const style = COVERAGE_STYLE[item.coverage];
          return (
            <div key={item.criterion_key} className="p-3 rounded-lg bg-white/5 border border-white/10 flex items-start justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <b className="text-white">{item.criterion_name}</b>
                  {item.is_gate && <span title={t('بوابة إلزامية', 'Mandatory gate')}>🛡️</span>}
                </div>
                {item.evidence_requirement && <p className="text-white/60">{item.evidence_requirement}</p>}
              </div>
              <span className={`px-2 py-0.5 rounded-full border font-bold shrink-0 ${style[0]}`}>{lang === 'ar' ? style[1] : style[2]}</span>
            </div>
          );
        })}
      </div>
      {missingCount > 0 && (
        <Link className="btn soft text-xs inline-block" href={`/knowledge?case=${x.id}`}>{t('رفع الأدلة الناقصة', 'Upload missing evidence')} ←</Link>
      )}
    </section>
  );
}
