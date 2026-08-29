import './globals.css';
import {IBM_Plex_Sans_Arabic,Inter} from 'next/font/google';
import {LanguageProvider} from '@/components/LanguageProvider';
import AppHeader from '@/components/AppHeader';
import AppSidebar from '@/components/AppSidebar';
import AppFooter from '@/components/AppFooter';

const arabic=IBM_Plex_Sans_Arabic({subsets:['arabic'],weight:['400','500','600','700'],variable:'--font-arabic'});
const latin=Inter({subsets:['latin'],variable:'--font-latin'});

// Release marker: keeps documentation-only release commits aligned with the deployed frontend SHA.
export const metadata={title:'قرار | منصة القرار المؤسسي',description:'حوّل ملفات المشروع وأسئلته إلى قرار واضح، موثّق، وقابل للتنفيذ.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl" className={`${arabic.variable} ${latin.variable}`}><body><LanguageProvider><AppHeader/><AppSidebar/><div id="main-content">{children}</div><AppFooter/></LanguageProvider></body></html>}
