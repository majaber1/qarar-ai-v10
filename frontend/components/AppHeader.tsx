'use client';

import Link from 'next/link';
import{usePathname}from'next/navigation';
import{useEffect,useState}from'react';
import{api,QNotification}from'@/lib/api';
import{useLang}from'./LanguageProvider';
import{buildNavLinks}from'@/lib/nav';

const ROLE_LABELS:Record<string,[string,string]>={
  executive:['تنفيذي','Executive'],
  project_manager:['مدير مشروع','Project Manager'],
  analyst:['محلل','Analyst'],
  developer:['مطوّر','Developer'],
  admin:['مسؤول النظام','Administrator'],
  platform_admin:['مسؤول منصة قرار','Qarar Platform Admin'],
};

// Minimum-viable notification bell (Phase 1B): polls unread count, shows a dropdown of recent
// notifications on click, marks them read. No email/webhook/push - just the DB-backed model.
function NotificationBell(){
  const{lang,t}=useLang();
  const[unread,setUnread]=useState(0);
  const[open,setOpen]=useState(false);
  const[items,setItems]=useState<QNotification[]>([]);

  useEffect(()=>{
    let active=true;
    const poll=()=>api.unreadNotificationCount().then(r=>{if(active)setUnread(r.unread)}).catch(()=>{});
    poll();
    const id=setInterval(poll,30000);
    return()=>{active=false;clearInterval(id)};
  },[]);

  function toggle(){
    const next=!open; setOpen(next);
    if(next) api.notifications().then(setItems).catch(()=>setItems([]));
  }

  async function markRead(n:QNotification){
    if(n.read_at) return;
    try{await api.markNotificationRead(n.id);}catch{}
    setItems(prev=>prev.map(x=>x.id===n.id?{...x,read_at:new Date().toISOString()}:x));
    setUnread(prev=>Math.max(0,prev-1));
  }

  return <div className="notificationBell">
    <button type="button" className="langBtn" aria-label={t('الإشعارات','Notifications')} aria-expanded={open} onClick={toggle}>
      🔔{unread>0&&<span className="notificationDot">{unread}</span>}
    </button>
    {open&&<div className="notificationDropdown" role="menu">
      {items.length===0&&<p className="notificationEmpty">{t('لا توجد إشعارات.','No notifications.')}</p>}
      {items.map(n=><button key={n.id} type="button" className={`notificationItem ${n.read_at?'':'unread'}`} onClick={()=>markRead(n)}>
        <span>{lang==='ar'?n.message_ar:n.message_en}</span>
        <time>{new Date(n.created_at).toLocaleString(lang==='ar'?'ar':'en')}</time>
      </button>)}
    </div>}
  </div>;
}

export default function AppHeader(){
  const{lang,setLang,t}=useLang();
  const path=usePathname();
  const[open,setOpen]=useState(false);
  const[account,setAccount]=useState<any>(null);
  const links=buildNavLinks(t,account?.role==='platform_admin');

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
        {account&&<NotificationBell/>}
        <button className="langBtn" type="button" aria-label={t('التبديل إلى الإنجليزية','Switch to Arabic')} onClick={()=>setLang(lang==='ar'?'en':'ar')}>{lang==='ar'?'English':'العربية'}</button>
        {!account&&<Link className="loginLink" href="/profile">{t('حسابي','My account')}</Link>}
        <Link className="navCta" href="/cases/new">{t('حالة قرار جديدة','New decision case')}</Link>
      </div>
    </div></header>
  </>;
}
