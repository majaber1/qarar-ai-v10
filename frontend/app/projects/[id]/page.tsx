'use client';
import {useEffect,useState} from 'react';
import {useParams} from 'next/navigation';
import Link from 'next/link';
import {api} from '@/lib/api';
import {useLang} from '@/components/LanguageProvider';

export default function ProjectWorkspace(){
  const {id}=useParams<{id:string}>();
  const {t,status:statusLabel}=useLang();
  const [project,setProject]=useState<any>(null);
  const [error,setError]=useState('');

  useEffect(()=>{
    let active=true;
    api.project(id).then(p=>{if(active)setProject(p)}).catch(()=>{if(active)setError(t('تعذر تحميل المشروع. تأكد من الصلاحية.','Could not load the project. Check your access.'))});
    return()=>{active=false};
  },[id]);

  if(error) return <main className="container"><div className="errorBox">{error}</div></main>;
  if(!project) return <main className="container">{t('جارٍ التحميل...','Loading...')}</main>;

  if(project.visibility==='name_only') return <main className="container createFlow">
    <div className="breadcrumb"><Link href="/project">{t('مساحة المشغّل','Operator workspace')}</Link><span>/</span>{project.name}</div>
    <header className="createHeader">
      <span className="pill blue">{t('وصول محدود','Limited access')}</span>
      <h1>{project.name}</h1>
      <p>{t('يمكنك رؤية اسم المشروع فقط. اطلب من مالك المشروع منحك عضوية لعرض التفاصيل.','You can see the project name only. Ask the project owner for membership to view details.')}</p>
    </header>
  </main>;

  const s=project.summary||{};

  return <main className="container createFlow">
    <div className="breadcrumb"><Link href="/project">{t('مساحة المشغّل','Operator workspace')}</Link><span>/</span>{project.name}</div>

    <header className="createHeader">
      <span className="pill blue">{t('مساحة المشروع','Project workspace')}</span>
      <h1>{project.name}</h1>
      <p>{project.objective}</p>
      <div className="criteriaHeroStats">
        <div><b>{project.owner}</b><small>{t('المالك','Owner')}</small></div>
        <div><b>{statusLabel(project.status)}</b><small>{t('الحالة','Status')}</small></div>
        <div><b>{s.cases??0}</b><small>{t('حالات القرار','Decision cases')}</small></div>
        <div><b>{s.approved_cases??0}</b><small>{t('معتمدة','Approved')}</small></div>
        <div><b>{s.evidence??0}</b><small>{t('ملفات الأدلة','Evidence files')}</small></div>
      </div>
      <div className="formActions" style={{justifyContent:'flex-start',gap:'.75rem',borderTop:'none',paddingTop:0}}>
        <Link className="btn primary" href={`/cases/new?project=${project.id}`}>＋ {t('حالة قرار جديدة','New decision case')}</Link>
        <Link className="btn secondary" href={`/knowledge?project=${project.id}`}>{t('إضافة أدلة','Add evidence')}</Link>
      </div>
    </header>

    <section className="sectionHead"><div><span className="kicker">{t('حالات القرار','Decision cases')}</span><h2>{t('كل الحالات المرتبطة بهذا المشروع','All cases linked to this project')}</h2></div></section>
    <div className="grid g3">
      {(project.cases||[]).length?project.cases.map((c:any)=>
        <Link className="card" href={`/project/${c.id}`} key={c.id}>
          <b>{c.title}</b>
          <div style={{marginTop:8}}><span className="badgeSm">{statusLabel(c.status)}</span></div>
        </Link>
      ):<div className="emptyState"><span>◇</span><b>{t('لا توجد حالات قرار بعد','No decision cases yet')}</b></div>}
    </div>

    <section className="sectionHead"><div><span className="kicker">{t('أدلة المشروع','Project evidence')}</span><h2>{t('الملفات المرتبطة بهذا المشروع','Files linked to this project')}</h2></div></section>
    <div className="sourceList">
      {(project.evidence||[]).length?project.evidence.map((e:any)=>
        <div className="sourceItem" key={e.id}>
          <span className="sourceIcon">{e.status==='ready'?'✓':'…'}</span>
          <div><b>{e.title}</b><small>{e.status} · v{e.version}</small></div>
        </div>
      ):<div className="emptyState"><span>↑</span><b>{t('لا توجد أدلة بعد','No evidence yet')}</b><Link href={`/knowledge?project=${project.id}`}>{t('رفع أدلة','Upload evidence')} ←</Link></div>}
    </div>
  </main>;
}
