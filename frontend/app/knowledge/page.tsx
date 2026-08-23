'use client';
import {Suspense,useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {api,QProject} from '@/lib/api';
import {useLang} from '@/components/LanguageProvider';

const ASK_TIMEOUT_MS = 75_000;

type PendingFile = {file:File; trust:string; sourceType:string};

export default function Page(){
  return (
    <Suspense fallback={<main className="container">جارٍ التحميل... / Loading...</main>}>
      <KnowledgePage />
    </Suspense>
  );
}

function KnowledgePage(){
  const {lang,t} = useLang();
  const searchParams = useSearchParams();
  const caseIdParam = searchParams.get('case') || '';
  const projectParam = searchParams.get('project') || '';

  const [caseCtx,setCaseCtx] = useState<any>(null);
  const [projects,setProjects] = useState<QProject[]>([]);
  const [projectId,setProjectId] = useState('');
  const [pending,setPending] = useState<PendingFile[]>([]);
  const [items,setItems] = useState<any[]>([]);
  const [editingId,setEditingId] = useState<number|null>(null);
  const [historyId,setHistoryId] = useState<number|null>(null);
  const [history,setHistory] = useState<any[]>([]);
  const [q,setQ] = useState('');
  const [answer,setAnswer] = useState<any>(null);
  const [askState,setAskState] = useState<'idle'|'asking'|'timeout'|'error'>('idle');
  const [busy,setBusy] = useState('');
  const [err,setErr] = useState('');

  async function load(pid=projectId,cid=caseIdParam){
    try{ setItems(await api.fabricSources(cid||undefined,pid||undefined)); }
    catch{ setErr(t('تعذر تحميل الملفات. سجّل الدخول أو تأكد من اتصال الخدمة.','Could not load files. Sign in or check the service connection.')); }
  }

  useEffect(()=>{
    api.projects().then(setProjects).catch(()=>{});
    if(caseIdParam){
      api.get(caseIdParam).then(c=>{
        setCaseCtx(c);
        const pid = c.project_id ? String(c.project_id) : '';
        setProjectId(pid);
        load(pid,caseIdParam);
      }).catch(()=>{ setErr(t('تعذر تحميل حالة القرار المرتبطة.','Could not load the linked decision case.')); load('', caseIdParam); });
    } else {
      const pid = projectParam || '';
      setProjectId(pid);
      load(pid,'');
    }
  },[]);

  useEffect(()=>{ if(!caseIdParam) load(projectId,''); },[projectId]);

  function addFiles(fileList: FileList | null){
    if(!fileList) return;
    const additions: PendingFile[] = Array.from(fileList).map(file=>({file,trust:'B',sourceType:'file'}));
    setPending(prev=>[...prev,...additions]);
  }

  function updatePending(index:number, updates:Partial<PendingFile>){
    setPending(prev=>prev.map((p,i)=>i===index?{...p,...updates}:p));
  }

  function removePending(index:number){
    setPending(prev=>prev.filter((_,i)=>i!==index));
  }

  async function uploadBatch(){
    if(!pending.length) return;
    setBusy('upload'); setErr('');
    let failures = 0;
    for(const p of pending){
      try{ await api.fabricUpload(p.file, caseIdParam||undefined, p.trust, projectId||undefined); }
      catch{ failures++; }
    }
    setPending([]);
    await load();
    setBusy('');
    if(failures) setErr(t(`تعذر رفع ${failures} من الملفات.`,`Failed to upload ${failures} file(s).`));
  }

  async function saveTrust(sourceId:number, trust:string, current:string){
    const reason = trust===current ? undefined : (window.prompt(t('سبب تغيير قوة المصدر (اختياري لكن يُسجَّل في سجل التدقيق)','Reason for changing source strength (optional, recorded in the audit trail)')) || undefined);
    try{
      await api.updateSource(sourceId,{trust_level:trust,reason});
      setItems(prev=>prev.map(x=>x.id===sourceId?{...x,trust_level:trust}:x));
      setEditingId(null);
      if(historyId===sourceId) loadHistory(sourceId);
    }catch{ setErr(t('تعذر تحديث قوة المصدر.','Could not update source strength.')); }
  }

  async function loadHistory(sourceId:number){
    setHistoryId(sourceId);
    try{ setHistory(await api.sourceHistory(sourceId)); }
    catch{ setHistory([]); }
  }

  async function ask(){
    setAskState('asking'); setErr(''); setAnswer(null);
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),ASK_TIMEOUT_MS);
    try{
      // Case-scoped questions are almost always "what does OUR evidence say" — forcing an
      // extra sequential external web-search OpenAI call (official_plus_organization) roughly
      // doubles latency and is a real contributor to slow/near-timeout Knowledge queries.
      const mode = caseIdParam ? 'organization_only' : 'official_plus_organization';
      const result = await api.fabricAsk({question:q,language:lang,mode,case_id:caseIdParam?Number(caseIdParam):undefined},controller.signal);
      setAnswer(result);
      setAskState('idle');
    }catch(e:any){
      if(e?.name==='AbortError') setAskState('timeout');
      else setAskState('error');
    }finally{
      clearTimeout(timer);
    }
  }

  const trustLabel:(v:string)=>string = v => ({
    A:t('موثوق رسمي','Authoritative/official'),
    B:t('داخلي من المؤسسة','Internal organization'),
    C:t('مورد أو جهة خارجية','Vendor/external'),
    D:t('غير متحقق منه','Unverified'),
  } as Record<string,string>)[v] || v;

  return <main className="container knowledgePage">
    {(caseCtx||projectParam)&&<div className="classificationBanner">
      <div>
        <b>{t('السياق الحالي','Current context')}</b>
        <div style={{fontSize:13,marginTop:4}}>
          {t('المؤسسة','Organization')} → {projects.find(p=>String(p.id)===projectId)?.name || (projectId?`#${projectId}`:t('مكتبة عامة','General library'))}
          {caseCtx && <> → {caseCtx.title}</>}
        </div>
      </div>
      {caseCtx && <Link className="btn secondary" href={`/project/${caseCtx.id}`}>{t('العودة للحالة','Back to case')} ←</Link>}
    </div>}

    <section className="knowledgeHeader">
      <div><span className="pill violet">{t('ملفات المؤسسة','Organization files')}</span><h1>{t('كل ملفات المشروع في مكان يفهمها.','All project files in one place that understands them.')}</h1><p>{t('اختر المشروع، ارفع ملفاته، ثم استخدمها كأدلة في حالات القرار التابعة له.','Choose a project, upload its files, then use them as evidence in its decision cases.')}</p></div>
      <div className="uploadHint"><b>{t('الترتيب الصحيح','Recommended flow')}</b><span>{t('مشروع ← ملفات ← حالة قرار ← تحليل موثّق','Project ← files ← decision case ← evidence-backed analysis')}</span></div>
    </section>

    {err&&<div className="errorBox">{err}</div>}

    <div className="knowledgeGrid">
      <section className="card uploadCard">
        <span className="stepTag">1</span>
        <h2>{t('رفع ملفات جديدة','Upload new files')}</h2>
        {!caseIdParam && <div className="field">
          <label>{t('يتبع لأي مشروع؟','Which project?')}</label>
          <select value={projectId} onChange={e=>setProjectId(e.target.value)}>
            <option value="">{t('مكتبة المؤسسة العامة','Organization library')}</option>
            {projects.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
          </select>
          {!projects.length&&<small><Link href="/projects/new">{t('أنشئ مشروعًا جديدًا','Create a project')} ←</Link></small>}
        </div>}

        <label className="dropZone">
          <input type="file" multiple onChange={e=>addFiles(e.target.files)}/>
          <b>{pending.length?t(`${pending.length} ملف مُحدد`,`${pending.length} file(s) selected`):t('اسحب الملفات هنا أو اخترها من جهازك (يمكن اختيار أكثر من ملف)','Drop files here or choose from your device (multi-select supported)')}</b>
          <span>{t('PDF، Word، Excel، CSV أو ملف نصي — حتى 100 MB لكل ملف','PDF, Word, Excel, CSV, or text — up to 100 MB per file')}</span>
        </label>

        {pending.map((p,idx)=>
          <div className="batchFileRow" key={idx}>
            <span className="fname">{p.file.name}</span>
            <select value={p.trust} onChange={e=>updatePending(idx,{trust:e.target.value})}>
              <option value="B">{t('داخلي','Internal')}</option>
              <option value="C">{t('مورد/خارجي','Vendor/external')}</option>
              <option value="D">{t('غير متحقق','Unverified')}</option>
            </select>
            <button type="button" className="btn secondary" onClick={()=>removePending(idx)} style={{padding:'4px 10px'}}>✕</button>
          </div>
        )}

        <button className="btn primary full" disabled={!pending.length||busy==='upload'} onClick={uploadBatch}>
          {busy==='upload'?t('جارٍ الرفع...','Uploading...'):t(`رفع ${pending.length||''} ملف وربطها`.trim(),`Upload ${pending.length||''} file(s) and link`.trim())}
        </button>
      </section>

      <section className="card askCard">
        <span className="stepTag coralBg">2</span>
        <h2>{t('اسأل في ملفاتك','Ask your files')}</h2>
        <p>{t('اكتب سؤالك بلغة العمل العادية وسنذكر مصادر الإجابة.','Ask naturally and Qarar will cite the answer sources.')}</p>
        <textarea value={q} onChange={e=>setQ(e.target.value)} placeholder={t('مثال: ما أهم المخاطر في هذا العقد؟','Example: What are the main risks in this contract?')}/>
        <button className="btn dark full" onClick={ask} disabled={!q.trim()||askState==='asking'}>
          {askState==='asking'?t('جارٍ البحث...','Searching...'):t('ابحث وأجب','Search and answer')}
        </button>
        {askState==='timeout'&&<div className="errorBox">{t('استغرق البحث وقتًا أطول من المتوقع.','The search took longer than expected.')} <button className="btn secondary" onClick={ask} style={{marginInlineStart:8}}>{t('إعادة المحاولة','Retry')}</button></div>}
        {askState==='error'&&<div className="errorBox">{t('تعذر البحث الآن.','Search is unavailable right now.')} <button className="btn secondary" onClick={ask} style={{marginInlineStart:8}}>{t('إعادة المحاولة','Retry')}</button></div>}
      </section>
    </div>

    {answer&&<section className="answerCard standalone">
      <span className="kicker">{t('إجابة موثقة','Evidence-backed answer')}</span>
      <div className="answerText">{answer.answer}</div>
      {!!answer.sources?.length&&<div className="sourceChips">{answer.sources.map((s:any,i:number)=><span key={i}>{s.title||s.url}</span>)}</div>}
    </section>}

    <section className="section">
      <div className="sectionHead compact">
        <div><span className="kicker">{t('مكتبة الملفات','File library')}</span><h2>{t('الملفات المضافة','Uploaded files')}</h2></div>
        <b>{items.length} {t('ملف','files')}</b>
      </div>
      <div className="sourceList" style={{gridTemplateColumns:'1fr'}}>
        {items.length?items.map(x=>
          <div key={x.id}>
            <div className="sourceItem" style={{alignItems:'center',justifyContent:'space-between'}}>
              <div style={{display:'flex',alignItems:'center',gap:12}}>
                <span className="sourceIcon">{x.trust_level}</span>
                <div><b>{x.title}</b><small>{x.status}</small></div>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                {editingId===x.id ? (
                  <div className="evidenceStrengthPicker">
                    {['A','B','C','D'].map(level=>
                      <button key={level} type="button" className={x.trust_level===level?'active':''} onClick={()=>saveTrust(x.id,level,x.trust_level)} disabled={level==='A'} title={level==='A'?t('محجوز للمصادر الموثقة رسميًا','Reserved for curated official sources'):trustLabel(level)}>
                        {level}
                      </button>
                    )}
                    <button type="button" onClick={()=>setEditingId(null)} style={{border:'none',background:'none',cursor:'pointer'}}>✕</button>
                  </div>
                ) : (
                  <button type="button" className="btn secondary" style={{padding:'6px 12px',fontSize:12}} onClick={()=>setEditingId(x.id)}>
                    {trustLabel(x.trust_level)} · {t('تعديل','Edit')}
                  </button>
                )}
                <button type="button" className="btn soft" style={{padding:'6px 12px',fontSize:12}} onClick={()=>historyId===x.id?setHistoryId(null):loadHistory(x.id)}>
                  {t('السجل','History')}
                </button>
              </div>
            </div>
            {historyId===x.id && (
              <div style={{padding:'8px 12px',fontSize:12,background:'rgba(255,255,255,.03)',borderRadius:8,marginTop:4}}>
                {history.length ? history.map((h,i)=>
                  <div key={i} style={{padding:'4px 0',borderBottom:i<history.length-1?'1px solid rgba(255,255,255,.08)':'none'}}>
                    {h.old_values && h.new_values ? (
                      <span>
                        {Object.keys(h.new_values).map(k=>`${k}: ${h.old_values[k]} → ${h.new_values[k]}`).join(', ')}
                      </span>
                    ) : <span>{h.event_type}</span>}
                    {h.reason && <span> · {h.reason}</span>}
                    <small style={{display:'block',opacity:.6}}>{h.actor} · {new Date(h.created_at).toLocaleString(lang==='ar'?'ar':'en')}</small>
                  </div>
                ) : <span style={{opacity:.6}}>{t('لا يوجد سجل تعديلات بعد','No edit history yet')}</span>}
              </div>
            )}
          </div>
        ):<div className="emptyState"><span>↑</span><b>{t('لا توجد ملفات في هذا النطاق','No files in this scope')}</b></div>}
      </div>
    </section>
  </main>;
}
