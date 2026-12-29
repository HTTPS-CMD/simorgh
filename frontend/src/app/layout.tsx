import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/providers";
import "./globals.css";

const vazirmatn = localFont({ src: "../fonts/vazirmatn.woff2", variable: "--font-vazirmatn", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3100"),
  title: { default: "ایرانیان پارت سیمرغ | پخش عمدهٔ لوازم یدکی خودرو", template: "%s | ایرانیان پارت سیمرغ" },
  description: "پخش عمدهٔ لوازم یدکی خودرو برای فروشگاه‌ها و تعمیرگاه‌های سراسر کشور؛ سفارش آنلاین، پیگیری ارسال و حساب مالی شفاف.",
  icons: { icon: { url: "/icon.svg", type: "image/svg+xml" } },
  openGraph: { type: "website", locale: "fa_IR", siteName: "ایرانیان پارت سیمرغ" },
};
export const viewport: Viewport = { themeColor: "#020C79", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      {/* A file of its own, so that pages built ahead of time get the colours too, before the first paint. */}
      {/* eslint-disable-next-line @next/next/no-css-tags -- it is made on request, not at build time */}
      <head><link rel="stylesheet" href="/theme.css" /></head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
