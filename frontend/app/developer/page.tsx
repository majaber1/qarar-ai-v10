'use client';
import {useEffect,useState} from 'react';
import CaseList from '@/components/CaseList';
import {api} from '@/lib/api';
import {useLang} from '@/components/LanguageProvider';

export default function Page(){
  const{t}=useLang();
  const[health,setHealth]=useState<any>(null),[catalog,setCatalog]=useState<any>(null),[provider,setProvider]=useState(''),[model,setModel]=useState('');
  useEffect(()=>{
    // Health is intentionally public/read-only; the cases list remains
    // session-protected. Calling the deployment health BFF avoids turning a
    // missing user session into a misleading system-wide "error" state.
    fetch('/api/deployment-health',{cache:'no-store'})
      .then(r=>r.json())
      .then((x:any)=>setHealth({...(x.backendHealth||{}),status:x.status==='ready'?'ok':'error'}))
      .catch(()=>setHealth({status:'error'}));
    api.aiCatalog().then((x:any)=>{setCatalog(x);setProvider(x.active.provider);setModel(x.active.model)}).catch(()=>{})
  },[]);

  return <main className="container">
    <section className="devHero">
      <span className="kicker light">AI OPERATIONS</span>
      <h1>{t('لوحة المطور والإدارة التقنية','Developer & AI Operations')}</h1>
      <p>{t('التوجيه، الوكلاء المتجاوزون، المصدر، الزمن، التكلفة، fallback وسجل التنفيذ.','Routing, skipped agents, provider, latency, cost, fallback and execution audit.')}</p>
    </section>
    <div className="devMetrics">
      <div className="card">
        <span>{t('حالة النظام','System status')}</span>
        <b className="metric" style={{color:health?.status==='ok'?'var(--emerald)':'#b65a5a'}}>{health?.status||'...'}</b>
      </div>
      <div className="card"><span>{t('قاعدة البيانات','Database')}</span><b className="metric">{health?.database||'...'}</b></div>
      <div className="card"><span>Version</span><b className="metric">{health?.version||'...'}</b></div>
      <div className="card"><span>{t('الهوية','Auth')}</span><b className="metric">{health?.auth||'...'}</b></div>
    </div>
    <h2 className="section">{t('القضايا','Cases')}</h2>
    {catalog&&<section className="card" style={{marginBottom:20}}><h2>{t('مزود الذكاء الاصطناعي','AI provider')}</h2><div className="g2"><div className="field"><label>{t('المزود','Provider')}</label><select value={provider} onChange={e=>{setProvider(e.target.value);setModel(catalog.providers.find((x:any)=>x.id===e.target.value)?.models?.[0]?.id||'')}}>{catalog.providers.map((x:any)=><option key={x.id} value={x.id}>{x.label}</option>)}</select></div><div className="field"><label>{t('الموديل','Model')}</label><select value={model} onChange={e=>setModel(e.target.value)}>{(catalog.providers.find((x:any)=>x.id===provider)?.models||[]).map((x:any)=><option key={x.id} value={x.id}>{x.label}</option>)}</select></div></div><small>{t('التغيير الفعلي للإنتاج يتم عبر إعدادات الخادم السرية.','Production changes are applied through server-side secret configuration.')}</small></section>}
    <CaseList base="/developer"/>
  </main>
}
