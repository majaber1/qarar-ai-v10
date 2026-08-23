'use client';

import Link from 'next/link';
import{usePathname}from'next/navigation';
import{useEffect,useState}from'react';
import{api}from'@/lib/api';
import{useLang}from'./LanguageProvider';

const ROLE_LABELS:Record<string,[string,string]>={
  executive:['تنفيذي','Executive'],
  project_manager:['مدير مشروع','Project Manager'],
  analyst:['محلل','Analyst'],
  developer:['مطوّر','Developer'],
  admin:['مسؤول النظام','Administrator'],
};

export default function AppHeader(){
  const{lang,setLang,t}=useLang();
  const path=usePathname();
  const[open,setOpen]=useState(false);
  const[account,setAccount]=useState<any>(null);
  const links=[
    ['/project',t('لوحة القيادة','Dashboard')],
    ['/executive',t('مكتب التنفيذي','Executive office')],
    ['/knowledge',t('أدلة القرار','Decision evidence')],
    ['/developer',t('إدارة النظام','System administration')],
  ];

  useEffect(()=>setOpen(false),[path]);
  useEffect(()=>{let active=true;api.profile().then(u=>{if(active)setAccount(u)}).catch(()=>{if(active)setAccount(null)});return()=>{active=false}},[path]);

  const roleLabel=account?.role?(ROLE_LABELS[account.role]?.[lang==='ar'?0:1]||account.role):'';

  return <>
    <a className="skipLink" href="#main-content">{t('تجاوز إلى المحتوى','Skip to content')}</a>
    <header className="top"><div className="topin">
      <Link className="brand" href="/" aria-label={t('قرار — الصفحة الرئيسية','Qarar — home')}><span className="mark" aria-hidden="true">ق</span><div><b>{t('قرار','QARAR')}</b><small>{t('وضوح يقود إلى قرار','Clarity that leads to action')}</small></div></Link>
      <button className="menuButton" type="button" aria-expanded={open} aria-controls="primary-navigation" onClick={()=>setOpen(value=>!value)}><span aria-hidden="true">{open?'×':'☰'}</span>{t('القائمة','Menu')}</button>
      <nav id="primary-navigation" className={`nav ${open?'open':''}`} aria-label={t('التنقل الرئيسي','Main navigation')}>{links.map(([href,label])=><Link aria-current={path.startsWith(href)?'page':undefined} className={path.startsWith(href)?'active':''} href={href} key={href}>{label}</Link>)}</nav>
      <div className={`headerActions ${open?'open':''}`}>
        {account&&<Link className="accountContext" href="/profile" title={t('حسابك ومساحة العمل','Your account and workspace')}>
          <span className="accountAvatar" aria-hidden="true">{(account.full_name||account.email||'?').trim().charAt(0).toUpperCase()}</span>
          <span className="accountMeta">
            <b>{account.full_name}</b>
            <small>{account.organization} · {t('مساحة','Workspace')} {account.tenant_id}{roleLabel?` · ${roleLabel}`:''}</small>
          </span>
        </Link>}
        <button className="langBtn" type="button" aria-label={t('التبديل إلى الإنجليزية','Switch to Arabic')} onClick={()=>setLang(lang==='ar'?'en':'ar')}>{lang==='ar'?'English':'العربية'}</button>
        {!account&&<Link className="loginLink" href="/profile">{t('حسابي','My account')}</Link>}
        <Link className="navCta" href="/cases/new">{t('حالة قرار جديدة','New decision case')}</Link>
      </div>
    </div></header>
  </>;
}
