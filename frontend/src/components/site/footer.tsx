import Link from "next/link";
import type { PublicSettings, Taxonomy } from "@/lib/api/types";
import { listedMakers, makerPath } from "@/lib/catalog";
import { toFa } from "@/lib/format";
import { Logo } from "../logo";

export function contactRows(s: PublicSettings): { label: string; value: string; href?: string }[] {
  return [
    { label: "تلفن", value: s["company.phone"], href: `tel:${s["company.phone"].replace(/[^\d+]/g, "")}` },
    { label: "پشتیبانی", value: s["company.mobile"], href: `tel:${s["company.mobile"].replace(/[^\d+]/g, "")}` },
    { label: "ایمیل", value: s["company.email"], href: `mailto:${s["company.email"]}` },
    { label: "نشانی", value: s["company.address"] },
    { label: "ساعت کاری", value: s["company.working_hours"] },
  ].filter((r) => r.value);
}

export function SiteFooter({ settings, taxonomy }: { settings: PublicSettings; taxonomy: Taxonomy | null }) {
  const rows = contactRows(settings), makers = taxonomy ? listedMakers(taxonomy).slice(0, 6) : [];
  const link = "inline-flex min-h-9 items-center text-white/75 transition-colors hover:text-white hover:underline";
  return (
    <footer className="no-print bg-navy-deep text-sm text-white/75">
      <div className="wrap grid gap-10 py-14 grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <Logo name={settings["company.name"]} src={settings["company.logo"]} light />
          <p className="mt-4 max-w-sm leading-7">پخش عمدهٔ لوازم یدکی خودرو به فروشگاه‌ها و تعمیرگاه‌ها.</p>
          {rows.length > 0 && <dl className="mt-5 grid gap-1.5">{rows.map((r) => <div key={r.label} className="flex gap-2"><dt className="text-white/70">{r.label}:</dt><dd className="text-white">{r.href ? <a href={r.href} className="hover:underline"><bdi>{r.label === "ایمیل" ? r.value : toFa(r.value)}</bdi></a> : toFa(r.value)}</dd></div>)}</dl>}
        </div>
        {makers.length > 0 && <nav aria-label="خودروسازها"><h2 className="mb-2 text-sm text-white">خودروسازها</h2><ul>{makers.map(({ maker }) => <li key={maker.id}><Link className={link} href={makerPath("", maker)}>{maker.name}</Link></li>)}</ul></nav>}
        <nav aria-label="کاتالوگ"><h2 className="mb-2 text-sm text-white">کاتالوگ</h2><ul><li><Link className={link} href="/catalog">انتخاب از روی خودرو</Link></li><li><Link className={link} href="/products">همهٔ قطعات</Link></li><li><Link className={link} href="/brands">برندهای قطعه</Link></li></ul></nav>
        <nav aria-label="شرکت"><h2 className="mb-2 text-sm text-white">شرکت</h2><ul><li><Link className={link} href="/about">دربارهٔ ما</Link></li><li><Link className={link} href="/contact">تماس با ما</Link></li><li><Link className={link} href="/cooperate">درخواست همکاری</Link></li><li><Link className={link} href="/login">ورود به پنل</Link></li></ul></nav>
      </div>
      <div className="border-t border-white/12"><p className="wrap py-5 text-xs text-white/70">نام و نشان خودروسازان متعلق به صاحبان آن‌هاست. <Link href="/credits" className="hover:underline">منبع عکس‌ها و نقشه</Link></p></div>
    </footer>
  );
}
