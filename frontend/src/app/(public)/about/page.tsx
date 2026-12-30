import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { IranMap } from "@/components/site/iran-map";
import { Button } from "@/components/ui/button";
import { getSettings, publicApi } from "@/lib/api/server";
import type { Schema, Taxonomy } from "@/lib/api/types";
import { toFa } from "@/lib/format";
import { seoMeta } from "@/lib/seo";

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/about");
export default async function AboutPage() {
  const [s, t, provinces] = await Promise.all([getSettings(), publicApi<Taxonomy>("taxonomy/"), publicApi<Schema["Province"][]>("provinces/")]);
  const covered = s["distribution.provinces"];
  const facts = [[covered.length, "استان تحت پوشش پخش"], [t?.brands.filter((b) => b.product_count > 0).length ?? 0, "برند قطعه"], [t?.vehicles.length ?? 0, "مدل خودرو در کاتالوگ"]].filter(([n]) => n) as [number, string][];
  return (
    <>
      <div className="wrap grid gap-10 py-14 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <h1 className="text-3xl sm:text-5xl sm:leading-snug">{s["company.name"]}</h1>
          <p className="mt-5 leading-9 whitespace-pre-line">{s["company.about"] || "شرکت بازرگانی لوازم یدکی خودرو. قطعه را به‌صورت عمده به فروشگاه‌های یدکی و تعمیرگاه‌ها می‌فروشیم و سفارش، ارسال، فاکتور و حساب هر همکار را در یک پنل نگه می‌داریم."}</p>
          {facts.length > 0 && <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">{facts.map(([n, l]) => <div key={l} className="flex flex-col"><dd className="nums text-4xl font-extrabold text-title">{toFa(n)}</dd><dt className="text-sm text-muted">{l}</dt></div>)}</dl>}
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl"><Image src="/images/brake.jpg" alt="دیسک و کالیپر ترمز خودرو" fill priority sizes="(min-width:1024px) 600px, 100vw" className="object-cover" /></div>
      </div>
      <section><div className="wrap grid gap-3 sm:gap-5 md:grid-cols-3">
        {[["فروش فقط به همکار", "حساب همکاری بعد از بررسی مدارک فعال می‌شود. قیمت‌ها عمومی نیست و هر گروه قیمت خودش را می‌بیند."], ["موجودی واقعی", "کالایی که سفارش آن تأیید می‌شود همان لحظه برای شما رزرو می‌شود و به دیگری فروخته نمی‌شود."], ["حساب روشن", "هر فاکتور، پرداخت و چک در صورتحساب ثبت می‌شود و مانده را همیشه می‌بینید."]].map(([h, p]) => <div key={h} className="surface p-6"><h2 className="text-lg">{h}</h2><p className="mt-2 leading-8 text-muted">{p}</p></div>)}
      </div></section>
      {provinces && covered.length > 0 && <section className="wrap py-16"><h2 className="mb-8 text-3xl">شبکهٔ پخش</h2><div className="surface rounded-3xl p-4 sm:p-8"><IranMap provinces={provinces} covered={covered} /></div></section>}
      <div className="wrap pb-16"><Button asChild><Link href="/cooperate">ثبت درخواست همکاری</Link></Button></div>
    </>
  );
}
