'use client';

import{useEffect}from'react';
import{useLang}from'@/components/LanguageProvider';

export default function ErrorPage({error,retry}:{error:Error&{digest?:string};retry:()=>void}){
  const{t}=useLang();
  useEffect(()=>{console.error(error)},[error]);

  return <main className="container">
    <div className="inlineError">
      <span>{t('حدث خطأ غير متوقع','Something went wrong')}</span>
      <p>{t('واجه النظام مشكلة أثناء عرض هذه الصفحة. يمكنك المحاولة مرة أخرى.','The system ran into a problem showing this page. You can try again.')}</p>
      <button type="button" className="btn primary" onClick={()=>retry()}>{t('إعادة المحاولة','Try again')}</button>
    </div>
  </main>;
}
