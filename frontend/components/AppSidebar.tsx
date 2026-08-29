'use client';

import Link from 'next/link';
import{usePathname}from'next/navigation';
import{useEffect,useState}from'react';
import{api}from'@/lib/api';
import{useLang}from'./LanguageProvider';
import{buildNavLinks}from'@/lib/nav';

// Persistent navigation for viewport widths where the top header's nav collapses behind a
// hamburger menu (below 1050px - see .nav{display:none} in globals.css). Positioned with a
// logical CSS property (inset-inline-start) so it renders on the right in Arabic (dir="rtl",
// the app default) and the left in English (dir="ltr") automatically, off the same `dir`
// attribute LanguageProvider already sets - no separate RTL/LTR branching needed here.
export default function AppSidebar(){
  const{t}=useLang();
  const path=usePathname();
  const[account,setAccount]=useState<any>(null);

  useEffect(()=>{let active=true;api.profile().then(u=>{if(active)setAccount(u)}).catch(()=>{if(active)setAccount(null)});return()=>{active=false}},[]);

  const links=buildNavLinks(t,account?.role==='platform_admin');

  return <nav className="sidebar" aria-label={t('التنقل الجانبي','Sidebar navigation')}>
    {links.map(([href,label])=>
      <Link aria-current={path.startsWith(href)?'page':undefined} className={path.startsWith(href)?'active':''} href={href} key={href}>{label}</Link>
    )}
  </nav>;
}
