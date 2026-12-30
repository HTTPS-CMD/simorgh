import { Search } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";

/** What to do when there is no such page: search for the part, or go on from one of the main pages. */
export const Missing = () => (
  <div className="mx-auto w-full max-w-lg px-4 pt-10 pb-20 sm:pt-16">
    <h1 className="text-3xl">این صفحه پیدا نشد</h1>
    <p className="mt-2 text-muted">شاید نشانی اشتباه باشد یا صفحه جابه‌جا شده باشد. قطعه را با کد یا نام پیدا کنید.</p>
    <form action="/products" role="search" className="mt-6 flex gap-2"><Input name="search" type="search" aria-label="جستجوی قطعه" placeholder="کد یا نام قطعه" className="h-12" /><Button type="submit" size="lg" aria-label="جستجو"><Search /></Button></form>
    <nav aria-label="صفحه‌های اصلی" className="mt-8 border-t pt-4"><ul className="grid">{[["/", "صفحهٔ اصلی"], ["/catalog", "انتخاب قطعه از روی خودرو"], ["/contact", "تماس با ما"], ["/login", "ورود به پنل"]].map(([href, label]) => <li key={href}><Link href={href} className="flex min-h-11 items-center font-bold text-title underline-offset-4 hover:underline">{label}</Link></li>)}</ul></nav>
  </div>
);
