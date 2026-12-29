import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { order } from "@/components/motion/order";
import { contactRows } from "@/components/site/footer";
import { IranMap } from "@/components/site/iran-map";
import { VehicleFinder } from "@/components/site/vehicle-finder";
import { Button } from "@/components/ui/button";
import { MakerGrid } from "@/features/catalog/makers";
import { ProductCard } from "@/features/catalog/product-card";
import { VehicleCard } from "@/features/catalog/vehicles";
import { getSettings, publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { formatNumber, toFa } from "@/lib/format";

const STEPS = [
  ["درخواست همکاری", "مشخصات فروشگاه یا تعمیرگاه و تصویر مدارک را می‌فرستید. کارشناس فروش بررسی و نوع حساب را تعیین می‌کند."],
  ["قیمت و سفارش", "در پنل خودتان قیمت همکاری، موجودی و تخفیف‌های فعال را می‌بینید و با کد قطعه سفارش می‌دهید."],
  ["ارسال و حساب", "مرحلهٔ آماده‌سازی و کد رهگیری بار، فاکتور، پرداخت و ماندهٔ حساب همیشه در پنل هست."],
];
const GROUPS = [
  { title: "فروشگاه‌های لوازم یدکی", items: ["قیمت فروشنده و تخفیف حجمی", "خرید اعتباری تا سقف تعیین‌شده", "ثبت و پیگیری چک", "صورتحساب و فاکتور قابل چاپ"] },
  { title: "تعمیرگاه‌ها و مراکز فنی", items: ["قیمت تعمیرکار", "سفارش سریع با کد قطعه از موبایل", "ارسال رسید پرداخت و دیدن نتیجهٔ بررسی", "پیگیری مرحله‌به‌مرحلهٔ سفارش"] },
];

function Head({ id, title, text, href, link }: { id: string; title: string; text?: string; href?: string; link?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mb-8">
      <div><h2 id={id} className="text-2xl sm:text-4xl">{title}</h2>{text && <p className="mt-1.5 max-w-2xl text-muted sm:text-lg">{text}</p>}</div>
      {href && <Link href={href} className="group inline-flex min-h-11 items-center gap-2 font-bold text-navy transition-colors hover:text-orange-ink">{link}<ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" aria-hidden /></Link>}
    </div>
  );
}

export default async function HomePage() {
  const [settings, taxonomy, featured, all, provinces] = await Promise.all([
    getSettings(), publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { featured: "true", page_size: "8" }),
    publicApi<Page<Schema["PublicProduct"]>>("products/", { page_size: "1" }), publicApi<Schema["Province"][]>("provinces/"),
  ]);
  const covered = settings["distribution.provinces"];
  const parents = (taxonomy?.categories ?? []).filter((c) => c.parent === null).slice(0, 8);
  const popular = [...(taxonomy?.vehicles ?? [])].sort((a, b) => b.product_count - a.product_count).slice(0, 4);
  const brands = (taxonomy?.brands ?? []).filter((b) => b.product_count > 0);
  const contacts = contactRows(settings);
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy-deep text-white">
        <Image src="/images/racks.jpg" alt="" fill priority sizes="100vw" className="-z-10 object-cover object-[50%_60%]" />
        <div className="absolute inset-0 -z-10 bg-navy-deep/78" />
        <div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-8 py-10 sm:py-16 lg:min-h-[min(46rem,calc(100svh-4.5rem))] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
          <div>
            <h1 className="enter text-3xl leading-[1.5]! text-white sm:text-5xl lg:text-6xl">پخش عمدهٔ لوازم یدکی خودرو</h1>
            <p className="enter mt-4 max-w-xl leading-8 text-white/85 sm:text-xl sm:leading-10" style={order(2)}>خودروساز و مدل را انتخاب کنید و فقط قطعات سازگار با همان خودرو را ببینید. قیمت همکاری و سفارش آنلاین در پنل شماست.</p>
            <div className="enter mt-6 flex flex-wrap gap-3" style={order(4)}><Button asChild size="lg"><Link href="/catalog">کاتالوگ خودروها</Link></Button><Button asChild size="lg" variant="onDark"><Link href="/cooperate">درخواست همکاری</Link></Button></div>
            {all && all.count > 0 && <dl className="enter mt-10 hidden gap-10 sm:flex" style={order(6)}>{([[all.count, "قطعه در کاتالوگ"], [taxonomy?.vehicles.length ?? 0, "مدل خودرو"], [covered.length, "استان تحت پوشش"]] as const).filter(([n]) => n > 0).map(([n, l]) => <div key={l} className="flex flex-col-reverse"><dt className="text-sm text-white/75">{l}</dt><dd className="nums text-3xl font-extrabold">{formatNumber(n)}</dd></div>)}</dl>}
          </div>
          {taxonomy && <div className="enter" style={order(3)}><VehicleFinder taxonomy={taxonomy} /></div>}
        </div>
      </section>

      {taxonomy && taxonomy.manufacturers.length > 0 && <section className="wrap pt-14 sm:pt-20" aria-labelledby="makers"><Head id="makers" title="انتخاب خودروساز" text="از برند خودرو شروع کنید." href="/catalog" link="همهٔ خودروسازها" /><MakerGrid taxonomy={taxonomy} limit={8} /></section>}

      {popular.length > 0 && taxonomy && (
        <section className="wrap pt-14 sm:pt-20" aria-labelledby="popular">
          <Head id="popular" title="خودروهایی با بیشترین قطعه" text="برای این مدل‌ها کاتالوگ کامل‌تری داریم." />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{popular.map((v, i) => { const maker = taxonomy.manufacturers.find((m) => m.id === v.manufacturer); return maker && <li key={v.id} className="enter" style={order(i)}><VehicleCard vehicle={v} maker={maker} index={i} /></li>; })}</ul>
        </section>
      )}

      {parents.length > 0 && (
        <section className="wrap pt-14 sm:pt-20" aria-labelledby="categories">
          <Head id="categories" title="دسته‌های قطعات" href="/products" link="همهٔ قطعات" />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {parents.map((c, i) => (
              <li key={c.id} className="enter" style={order(i)}>
                <Link href={`/products?category=${c.id}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-navy shadow-card transition-shadow duration-300 hover:shadow-lift">
                  {c.image && <img src={c.image} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105" />}
                  <span className="absolute inset-0 bg-linear-to-t from-navy-deep/92 via-navy-deep/30 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-3.5 text-white sm:p-5"><span className="block font-extrabold sm:text-xl">{c.name}</span><span className="mt-0.5 hidden truncate text-sm text-white/85 sm:block">{taxonomy!.categories.filter((x) => x.parent === c.id).map((x) => x.name).join("، ")}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {featured && featured.results.length > 0 && (
        <section className="wrap pt-14 sm:pt-20" aria-labelledby="featured">
          <Head id="featured" title="قطعات منتخب" text="قیمت و موجودی بعد از ورود به حساب همکاری نمایش داده می‌شود." href="/products" link="همهٔ قطعات" />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{featured.results.map((p, i) => <li key={p.id} className="enter" style={order(i)}><ProductCard product={p} /></li>)}</ul>
        </section>
      )}

      {brands.length > 0 && (
        <section className="wrap pt-14 sm:pt-20" aria-labelledby="brands">
          <Head id="brands" title="برندهای قطعه" href="/brands" link="معرفی برندها" />
          <ul className="-mx-4 flex scroll-x gap-3 px-4 pb-6 md:mx-0 md:flex-wrap md:px-0">{brands.map((b) => <li key={b.id} className="shrink-0"><Link href={`/products?brand=${b.id}`} className="surface flex h-16 min-w-36 items-center justify-center px-6 font-extrabold text-navy transition-shadow duration-300 hover:shadow-lift">{b.logo ? <img src={b.logo} alt={b.name} loading="lazy" className="max-h-9 max-w-28 object-contain" /> : b.name}</Link></li>)}</ul>
        </section>
      )}

      <section className="mt-10 bg-white sm:mt-14" aria-labelledby="about">
        <div className="wrap grid gap-8 py-14 sm:py-20 lg:grid-cols-2 lg:items-center lg:gap-16">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl lg:aspect-[5/6] lg:max-h-[38rem]"><Image src="/images/mechanic.jpg" alt="تعمیرکار با کمک‌فنر خودرو در دست" fill sizes="(min-width: 1024px) 640px, 100vw" className="object-cover object-[50%_40%]" /></div>
          <div>
            <h2 id="about" className="text-2xl sm:text-4xl sm:leading-snug">{settings["company.name"]} برای همکاران</h2>
            <p className="mt-4 max-w-2xl leading-8 whitespace-pre-line">{settings["company.about"] || "کار ما تأمین و پخش عمدهٔ لوازم یدکی است. مشتری ما فروشگاه یدکی و تعمیرگاه است، نه مصرف‌کنندهٔ نهایی؛ برای همین هر همکار حساب، قیمت و شرایط پرداخت خودش را دارد."}</p>
            <ol className="mt-6">
              {STEPS.map(([title, text], i) => <li key={title} className="grid grid-cols-[3.5rem_1fr] py-4"><span className="nums grid size-10 place-items-center rounded-full bg-navy font-bold text-white">{toFa(i + 1)}</span><div><h3 className="text-lg">{title}</h3><p className="mt-1 leading-7 text-muted">{text}</p></div></li>)}
            </ol>
            <Button asChild variant="navy" size="lg" className="mt-4"><Link href="/about">آشنایی با شرکت</Link></Button>
          </div>
        </div>
      </section>

      {provinces && covered.length > 0 && (
        <section className="wrap py-14 sm:py-20" aria-labelledby="network">
          <Head id="network" title={`شبکهٔ پخش در ${toFa(covered.length)} استان`} text="همکار استان دیگری هستید؟ درخواست بدهید تا دربارهٔ ارسال به شهرتان تماس بگیریم." />
          <div className="surface rounded-3xl p-4 sm:p-8"><IranMap provinces={provinces} covered={covered} /></div>
        </section>
      )}

      <section className="bg-navy text-white" aria-labelledby="contact">
        <div className="wrap grid gap-10 py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="contact" className="text-2xl text-white sm:text-4xl sm:leading-snug">همکار ما شوید</h2>
            <p className="mt-3 max-w-lg leading-8 text-white/85 sm:text-lg">پیش از ثبت درخواست سؤالی دارید؟ پیام بگذارید تا واحد فروش پاسخ بدهد.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Button asChild size="lg"><Link href="/cooperate">ثبت درخواست همکاری</Link></Button><Button asChild size="lg" variant="onDark"><Link href="/contact">فرستادن پیام</Link></Button></div>
            {contacts.length > 0 && <dl className="mt-8 grid gap-4">{contacts.map((r) => <div key={r.label}><dt className="text-sm text-white/75">{r.label}</dt><dd className="mt-0.5">{r.href ? <a href={r.href} className="hover:underline"><bdi>{r.value}</bdi></a> : r.value}</dd></div>)}</dl>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {GROUPS.map((g) => <div key={g.title} className="rounded-2xl bg-white/7 p-6"><h3 className="text-lg text-white">{g.title}</h3><ul className="mt-3 grid gap-2 text-sm leading-7 text-white/85">{g.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
          </div>
        </div>
      </section>
    </>
  );
}
