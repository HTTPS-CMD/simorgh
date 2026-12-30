import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Nut, Rotor } from "@/components/brand";
import { contactRows } from "@/components/site/footer";
import { Hero } from "@/components/site/home/hero";
import { BrakeStory, Count, Glide, PromoCards, Reveal, Steps } from "@/components/site/home/parts";
import { StillArea } from "@/components/site/home/still";
import { WebApp } from "@/components/site/home/web-app";
import { IranMap } from "@/components/site/iran-map";
import { VehicleFinder } from "@/components/site/vehicle-finder";
import { Button } from "@/components/ui/button";
import { MakerGrid } from "@/features/catalog/makers";
import { ProductCard } from "@/features/catalog/product-card";
import { getHome, getSettings, publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { brandPath, categoryPath, vehicleHref } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { seoMeta } from "@/lib/seo";

const STEPS = [
  ["درخواست همکاری", "مشخصات فروشگاه یا تعمیرگاه و تصویر مدارک را می‌فرستید. کارشناس فروش بررسی می‌کند و حساب نقدی یا اعتباری شما را فعال می‌کند."],
  ["قیمت و سفارش", "در پنل خودتان قیمت همکاری، موجودی و تخفیف‌های فعال را می‌بینید و با کد قطعه سفارش می‌دهید."],
  ["ارسال و حساب", "مرحلهٔ آماده‌سازی و کد رهگیری بار، فاکتور، پرداخت و ماندهٔ حساب همیشه در پنل هست."],
] as const;
const GROUPS = [
  { title: "خرید اعتباری", items: ["قیمت همکاری و تخفیف حجمی", "خرید اعتباری تا سقف تعیین‌شده", "ثبت و پیگیری چک", "صورتحساب و فاکتور قابل چاپ"] },
  { title: "خرید نقدی", items: ["قیمت نقدی و تخفیف‌های فعال", "سفارش سریع با کد قطعه از موبایل", "ارسال رسید پرداخت و دیدن نتیجهٔ بررسی", "پیگیری مرحله‌به‌مرحلهٔ سفارش"] },
];
/** Places in the category mosaic: the first and the sixth are wide. */
const MOSAIC = ["lg:col-span-2", "", "", "", "", "lg:col-span-2", "lg:col-span-2", "lg:col-span-2"];

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/");

function Head({ id, title, text, href, link }: { id: string; title: string; text?: string; href?: string; link?: string }) {
  return (
    <Reveal way="start" className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mb-8">
      <div><h2 id={id} className="text-[1.7rem] font-black sm:text-5xl sm:leading-snug">{title}</h2>{text && <p className="mt-1.5 max-w-2xl text-muted sm:text-lg">{text}</p>}</div>
      {href && <Link href={href} className="group inline-flex min-h-11 items-center gap-2 font-bold text-title transition-colors hover:text-orange-ink">{link}<ArrowLeft className="size-4 transition-transform duration-300 group-hover:-translate-x-1" aria-hidden /></Link>}
    </Reveal>
  );
}

export default async function HomePage() {
  const [home, settings, taxonomy, featured, all, provinces] = await Promise.all([
    getHome(), getSettings(), publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { featured: "true", page_size: "8" }),
    publicApi<Page<Schema["PublicProduct"]>>("products/", { page_size: "1" }), publicApi<Schema["Province"][]>("provinces/"),
  ]);
  const covered = settings["distribution.provinces"], categories = taxonomy?.categories ?? [];
  const parents = categories.filter((c) => c.parent === null).slice(0, 8);
  const cars = (taxonomy?.vehicles ?? []).filter((v) => v.image);
  const brands = (taxonomy?.brands ?? []).filter((b) => b.product_count > 0), shown = brands.slice(0, 16);
  const brake = categories.filter((c) => /ترمز|دیسک|لنت|کالیپر|توپی/.test(c.name)).slice(0, 5);
  const contacts = contactRows(settings);
  const facts = ([[all?.count ?? 0, "قطعه در کاتالوگ"], [taxonomy?.vehicles.length ?? 0, "مدل خودرو"], [brands.length, "برند قطعه"], [covered.length, "استان تحت پوشش"]] as const).filter(([n]) => n > 0);
  return (
    <StillArea>
      <Hero banners={home.hero} seconds={home.slide_seconds} notices={home.notices} noticeSeconds={home.notice_seconds} heading={`${settings["company.name"]}، پخش عمدهٔ لوازم یدکی خودرو`} />

      {taxonomy && <div className="wrap relative z-20 pt-10 sm:pt-12"><Reveal way="drop"><VehicleFinder taxonomy={taxonomy} /></Reveal></div>}

      <WebApp />

      {home.promo.length > 0 && <section className="wrap pt-10 sm:pt-14" aria-label="پیشنهادهای همکاری"><PromoCards banners={home.promo} /></section>}

      {cars.length > 0 && taxonomy && (
        <section className="pt-14 sm:pt-24" aria-labelledby="cars">
          <div className="wrap"><Head id="cars" title="خودروی شما کدام است؟" text="روی خودرو بزنید تا فقط قطعات سازگار با آن را ببینید." href="/catalog" link="همهٔ خودروها" /></div>
          <Glide seconds={cars.length * 6}>
            {cars.map((v) => (
              <li key={v.id} className="w-60 shrink-0 ps-4 sm:w-80 sm:ps-6">
                <Link href={vehicleHref(taxonomy, v.id)} className="group surface block overflow-hidden transition-shadow duration-300 hover:shadow-lift">
                  <span className="block overflow-hidden bg-card"><img src={v.image!} alt={`${v.brand} ${v.name}`} loading="lazy" className="aspect-[3/2] w-full object-contain transition-transform duration-500 ease-out group-hover:scale-105" /></span>
                  <span className="flex items-center justify-between gap-2 bg-navy px-5 py-4 text-white transition-colors duration-300 group-hover:bg-orange group-hover:text-on-orange"><span className="font-extrabold sm:text-lg">{v.name}</span><span className="text-sm">{v.product_count ? `${toFa(v.product_count)} قطعه` : v.brand}</span></span>
                </Link>
              </li>
            ))}
          </Glide>
        </section>
      )}

      {facts.length > 0 && (
        <section className="wrap pt-10 sm:pt-14" aria-label="کاتالوگ در یک نگاه">
          <dl className="grid grid-cols-2 gap-y-8 border-y-2 border-navy/10 py-8 sm:py-12 lg:flex lg:justify-between">
            {facts.map(([n, l]) => <div key={l} className="flex flex-col-reverse items-center gap-1 text-center lg:flex-1"><dt className="font-medium text-muted">{l}</dt><dd className="text-5xl font-black text-title sm:text-7xl"><Count value={n} /></dd></div>)}
          </dl>
        </section>
      )}

      {taxonomy && taxonomy.manufacturers.length > 0 && <section className="wrap pt-14 pb-14 sm:pt-20 sm:pb-24" aria-labelledby="makers"><Head id="makers" title="انتخاب خودروساز" text="از برند خودرو شروع کنید." href="/catalog" link="همهٔ خودروسازها" /><MakerGrid taxonomy={taxonomy} limit={8} /></section>}

      <BrakeStory links={brake.map((c) => ({ name: c.name, href: categoryPath(c) }))} />

      {parents.length > 0 && (
        <section className="wrap pt-14 sm:pt-24" aria-labelledby="categories">
          <Head id="categories" title="دسته‌های قطعات" href="/products" link="همهٔ قطعات" />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {parents.map((c, i) => (
              <li key={c.id} className={MOSAIC[i]}>
                <Reveal way="grow" delay={(i % 4) * 0.07} className="h-full">
                  <Link href={categoryPath(c)} className="group relative block aspect-square h-full w-full overflow-hidden rounded-3xl bg-navy shadow-card transition-shadow duration-300 hover:shadow-lift sm:aspect-[4/3] lg:aspect-auto lg:h-72">
                    {c.image && <img src={c.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-108" />}
                    <span className="absolute inset-0 bg-linear-to-t from-navy-deep via-navy-deep/35 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 h-1.5 origin-right scale-x-0 bg-orange transition-transform duration-500 group-hover:scale-x-100" />
                    <span className="on-photo absolute inset-x-0 bottom-0 p-4 text-white sm:p-6"><span className="block text-lg font-black sm:text-2xl">{c.name}</span><span className="mt-0.5 hidden truncate text-sm text-white/90 sm:block">{categories.filter((x) => x.parent === c.id).map((x) => x.name).join("، ")}</span></span>
                  </Link>
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      )}

      {featured && featured.results.length > 0 && (
        <section className="wrap pt-14 sm:pt-24" aria-labelledby="featured">
          <Head id="featured" title="قطعات منتخب" text="قیمت و موجودی بعد از ورود به حساب همکاری نمایش داده می‌شود." href="/products" link="همهٔ قطعات" />
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{featured.results.map((p, i) => <li key={p.id}><Reveal delay={(i % 4) * 0.06} className="h-full"><ProductCard product={p} /></Reveal></li>)}</ul>
        </section>
      )}

      {brands.length > 0 && (
        <section className="pt-14 sm:pt-24" aria-labelledby="brands">
          <div className="wrap"><Head id="brands" title="برندهای قطعه" href="/brands" link="معرفی برندها" /></div>
          <Glide seconds={shown.length * 7} back className="items-center">
            {[...shown, ...shown].map((b, i) => (
              <li key={i} className="shrink-0" aria-hidden={i >= shown.length || undefined}>
                <Link href={brandPath(b)} tabIndex={i >= shown.length ? -1 : undefined} className="flex h-20 items-center gap-6 px-6 text-3xl font-black whitespace-nowrap text-title transition-colors duration-200 hover:text-orange-ink sm:text-5xl">{b.logo ? <img src={b.logo} alt={b.name} loading="lazy" className="max-h-14 max-w-40 object-contain" /> : b.name}<Nut className="moves size-7 animate-turn text-orange [animation-duration:9s] sm:size-9" /></Link>
              </li>
            ))}
          </Glide>
        </section>
      )}

      <section className="mt-14 bg-card sm:mt-20" aria-labelledby="about">
        <div className="wrap grid gap-10 py-14 sm:py-24 lg:grid-cols-2 lg:items-center lg:gap-20">
          <Reveal way="end" className="relative">
            <Rotor className="moves absolute -start-16 -bottom-16 size-64 animate-turn text-navy/12 [animation-duration:50s] sm:size-96" />
            <div className="leaf relative aspect-[4/3] w-full overflow-hidden lg:aspect-[5/6] lg:max-h-[40rem]"><Image src="/images/mechanic.jpg" alt="تعمیرکار با کمک‌فنر خودرو در دست" fill sizes="(min-width: 1024px) 640px, 100vw" className="object-cover object-[50%_40%]" /></div>
          </Reveal>
          <div>
            <h2 id="about" className="text-[1.7rem] font-black sm:text-5xl sm:leading-snug">{settings["company.name"]} برای همکاران</h2>
            <p className="mt-4 max-w-2xl leading-8 whitespace-pre-line sm:text-lg sm:leading-9">{settings["company.about"] || "کار ما تأمین و پخش عمدهٔ لوازم یدکی است. مشتری ما فروشگاه یدکی و تعمیرگاه است، نه مصرف‌کنندهٔ نهایی؛ برای همین هر همکار حساب، قیمت و شرایط پرداخت خودش را دارد."}</p>
            <Steps items={STEPS} />
            <Button asChild variant="navy" size="lg" className="mt-4"><Link href="/about">آشنایی با شرکت</Link></Button>
          </div>
        </div>
      </section>

      {provinces && covered.length > 0 && (
        <section className="wrap py-14 sm:py-24" aria-labelledby="network">
          <Head id="network" title={`شبکهٔ پخش در ${toFa(covered.length)} استان`} text="همکار استان دیگری هستید؟ درخواست بدهید تا دربارهٔ ارسال به شهرتان تماس بگیریم." />
          <Reveal way="fade" className="surface rounded-3xl p-4 sm:p-8"><IranMap provinces={provinces} covered={covered} alive /></Reveal>
        </section>
      )}

      <section className={cn("relative isolate overflow-hidden area-cta", !covered.length && "mt-14")} aria-labelledby="contact">
        <Rotor className="moves absolute -end-40 -bottom-72 -z-10 size-[52rem] animate-turn text-current/8 [animation-duration:110s]" />
        <div className="wrap grid gap-10 py-14 sm:py-24 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <h2 id="contact" className="text-4xl font-black text-current sm:text-7xl sm:leading-tight">همکار ما شوید</h2>
            <p className="mt-4 max-w-lg leading-8 font-medium sm:text-xl sm:leading-9">پیش از ثبت درخواست سؤالی دارید؟ پیام بگذارید تا واحد فروش پاسخ بدهد.</p>
            <div className="mt-7 flex flex-wrap gap-3"><Button asChild size="lg" variant="navy" className="h-14 px-8 text-lg"><Link href="/cooperate">ثبت درخواست همکاری</Link></Button><Button asChild size="lg" variant="outline" className="h-14 border-0 px-8 text-lg"><Link href="/contact">فرستادن پیام</Link></Button></div>
            {contacts.length > 0 && <dl className="mt-8 grid gap-4">{contacts.map((r) => <div key={r.label}><dt className="text-sm">{r.label}</dt><dd className="mt-0.5 font-bold">{r.href ? <a href={r.href} className="hover:underline"><bdi>{r.value}</bdi></a> : r.value}</dd></div>)}</dl>}
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2">
            {GROUPS.map((g, i) => <Reveal key={g.title} way="end" delay={0.1 + i * 0.1} className="h-full"><div className="leaf-sm h-full bg-navy p-7 text-white"><h3 className="text-xl text-white">{g.title}</h3><ul className="mt-4 grid gap-2.5 leading-7 text-white/90">{g.items.map((x) => <li key={x} className="flex gap-3"><Nut className="mt-1.5 size-4 shrink-0 text-glow" />{x}</li>)}</ul></div></Reveal>)}
          </div>
        </div>
      </section>
    </StillArea>
  );
}
