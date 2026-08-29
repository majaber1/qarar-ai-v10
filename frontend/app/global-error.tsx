'use client';

import{useEffect}from'react';

// global-error catches failures in the root layout itself (LanguageProvider, AppHeader, etc.),
// so it cannot rely on useLang() - it renders outside that provider and must define its own
// <html>/<body>. Kept bilingual with static text since this is the last-resort fallback.
export default function GlobalError({error,retry}:{error:Error&{digest?:string};retry:()=>void}){
  useEffect(()=>{console.error(error)},[error]);

  return <html lang="ar" dir="rtl">
    <body style={{fontFamily:'system-ui,sans-serif',padding:'48px',textAlign:'center'}}>
      <h2>حدث خطأ غير متوقع / Something went wrong</h2>
      <p>واجه النظام مشكلة أثناء تحميل التطبيق. يمكنك المحاولة مرة أخرى.<br/>
      The application ran into a problem loading. You can try again.</p>
      <button type="button" onClick={()=>retry()} style={{padding:'10px 20px',borderRadius:'8px',border:0,background:'#126b51',color:'#fff',fontWeight:700,cursor:'pointer'}}>
        إعادة المحاولة / Try again
      </button>
    </body>
  </html>;
}
