import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ServiceWorker } from "@/components/install";
import { Providers } from "@/components/providers";
import "./globals.css";

const vazirmatn = localFont({ src: "../fonts/vazirmatn.woff2", variable: "--font-vazirmatn", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3100"),
  title: { default: "ایرانیان پارت سیمرغ | پخش عمدهٔ لوازم یدکی خودرو", template: "%s | ایرانیان پارت سیمرغ" },
  description: "پخش عمدهٔ لوازم یدکی خودرو برای فروشگاه‌ها و تعمیرگاه‌های سراسر کشور؛ سفارش آنلاین، پیگیری ارسال و حساب مالی شفاف.",
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml" }, apple: "/app-icon/180" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "پارت سیمرغ", statusBarStyle: "default" },
  other: { "apple-mobile-web-app-capable": "yes" },
  openGraph: { type: "website", locale: "fa_IR", siteName: "ایرانیان پارت سیمرغ", images: ["/share.png"] },
};
export const viewport: Viewport = { themeColor: "#020C79", width: "device-width", initialScale: 1 };

/** Chrome offers installation once, often before the page is interactive, so the offer is kept for lib/install.ts. */
const KEEP_PROMPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.simorghInstall=e;dispatchEvent(new Event("simorgh-install"))})`;

/** Lets sections wait out of sight until they are reached. If the page has not come alive after four seconds, everything is shown. */
const REVEAL = `document.documentElement.dataset.js="";setTimeout(function(){window.simorghAlive||delete document.documentElement.dataset.js},4000)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} suppressHydrationWarning>
      {/* A file of its own, so that pages built ahead of time get the colours too, before the first paint. */}
      {/* eslint-disable-next-line @next/next/no-css-tags -- it is made on request, not at build time */}
      <head><link rel="stylesheet" href="/theme.css" /><script dangerouslySetInnerHTML={{ __html: KEEP_PROMPT + ";" + REVEAL }} /></head>
      <body>
        <Providers>{children}</Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
