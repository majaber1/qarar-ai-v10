import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Amiri, Cormorant_Garamond, IBM_Plex_Sans_Arabic, Inter, Special_Elite } from "next/font/google";
import { LocaleProvider } from "@/ui/i18n";
import "./globals.css";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display" });
const ui = Inter({ subsets: ["latin"], variable: "--font-ui" });
const type = Special_Elite({ subsets: ["latin"], weight: "400", variable: "--font-type" });
const arDisplay = Amiri({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-ar-display" });
const arUi = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--font-ar-ui" });

export const metadata: Metadata = {
  title: "ROOM 307 — A Marsa Bay Mystery",
  description: "An AI-powered noir detective and interrogation game. English & العربية.",
};

export const viewport: Viewport = { themeColor: "#0b0a08", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const locale = jar.get("r307_lang")?.value === "ar" ? "ar" : "en";
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className={`${display.variable} ${ui.variable} ${type.variable} ${arDisplay.variable} ${arUi.variable}`}>
      <body>
        <div className="grain" aria-hidden />
        <div className="vignette" aria-hidden />
        <LocaleProvider initial={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
