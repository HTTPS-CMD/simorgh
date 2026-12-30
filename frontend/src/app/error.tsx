"use client";
import Link from "next/link";
import { FocusHeader } from "@/components/focus-header";
import { Button } from "@/components/ui/button";
import { BRAND_NAME } from "@/lib/brand";
import { useSettings } from "@/lib/session";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const settings = useSettings();
  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <FocusHeader name={settings?.["company.name"] ?? BRAND_NAME} logo={settings?.["company.logo"]} />
      <main id="main" className="mx-auto w-full max-w-lg flex-1 px-4 pt-6 pb-16 sm:pt-12" role="alert">
        <h1 className="text-3xl">این صفحه باز نشد</h1><p className="mt-2 text-muted">اطلاعاتی که قبلاً ثبت کرده‌اید سر جایش است. دوباره امتحان کنید؛ اگر باز هم نشد، چند دقیقه صبر کنید.</p>
        <div className="mt-6 flex flex-wrap gap-2"><Button size="lg" onClick={reset}>باز کردن دوباره</Button><Button asChild size="lg" variant="outline"><Link href="/">صفحهٔ اصلی</Link></Button></div>
      </main>
    </div>
  );
}
