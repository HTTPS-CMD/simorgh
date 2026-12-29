"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="grid min-h-[60vh] place-items-center p-6 text-center"><div><h1 className="text-2xl">این صفحه باز نشد</h1><p className="mt-2 text-muted">خطایی در نمایش صفحه رخ داد. اطلاعات ثبت‌شدهٔ شما سر جایش است.</p><Button className="mt-6" onClick={reset}>تلاش دوباره</Button></div></main>;
}
