import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="grid min-h-dvh place-items-center p-6 text-center"><div><p className="text-5xl font-bold text-orange">۴۰۴</p><h1 className="mt-3 text-2xl">این صفحه پیدا نشد</h1><p className="mt-2 text-muted">نشانی را بررسی کنید یا از صفحهٔ اصلی ادامه دهید.</p><Button asChild className="mt-6"><Link href="/">صفحهٔ اصلی</Link></Button></div></main>;
}
