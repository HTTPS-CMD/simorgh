import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { contactRows } from "@/components/site/footer";
import { IranMap } from "@/components/site/iran-map";
import { ProductCard } from "@/components/site/product-card";
import { Button } from "@/components/ui/button";
import { getSettings, publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { formatNumber, toFa } from "@/lib/format";

const STEPS = [
  ["درخواست همکاری", "مشخصات فروشگاه یا تعمیرگاه و تصویر مدارک را می‌فرستید. کارشناس فروش بررسی و نوع حساب را تعیین می‌کند."],
  ["قیمت و سفارش", "در پنل خودتان قیمت همکاری، موجودی و تخفیف‌های فعال را می‌بینید و با کد قطعه سفارش می‌دهید."],
  ["ارسال و حساب", "مرحلهٔ آماده‌سازی و کد رهگیری بار، فاکتور، پرداخت و ماندهٔ حساب همیشه در پنل هست."],
];

export default async function HomePage() {
  const [settings, taxonomy, featured, all, provinces] = await Promise.all([
    getSettings(), publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { featured: "true", page_size: "8" }),
    publicApi<Page<Schema["PublicProduct"]>>("products/", { page_size: "1" }), publicApi<Schema["Province"][]>("provinces/"),
  ]);
  const covered = settings["distribution.provinces"];
  const parents = (taxonomy?.categories ?? []).filter((c) => c.parent === null).slice(0, 8);
  const contacts = contactRows(settings);
  return (
    <>
      <section className="relative isolate overflow-hidden bg-navy-deep text-white">
        <Image src="/images/racks.jpg" alt="" fill priority sizes="100vw" className="-z-10 object-cover object-[50%_60%]" />
        <div className="absolute inset-0 -z-10 bg-navy-deep/72" />
        <div className="wrap flex min-h-[calc(100svh-4.5rem)] flex-col justify-center py-16 lg:min-h-[640px]">
          <h1 className="max-w-3xl text-4xl leading-[1.45] text-white sm:text-5xl sm:leading-[1.4]">پخش عمدهٔ لوازم یدکی برای فروشگاه‌ها و تعمیرگاه‌ها</h1>
          <p className="mt-5 max-w-xl text-lg leading-9 text-white/85">قطعه را با کد، نام یا مدل خودرو پیدا کنید، قیمت همکاری خودتان را ببینید و سفارش را آنلاین ثبت کنید.</p>
          <form action="/products" className="mt-8 flex max-w-xl gap-2 rounded-xl bg-white p-2">
            <label className="relative flex-1"><span className="sr-only">کد یا نام قطعه</span><Search className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
              <input name="search" placeholder="کد یا نام قطعه" className="h-12 w-full rounded-lg bg-transparent ps-11 pe-2 text-ink outline-none placeholder:text-[#7b8593]" /></label>
            <Button type="submit" size="lg">پیدا کردن قطعه</Button>
          </form>
          <p className="mt-6 text-sm text-white/80">
            {all && all.count > 0 && <>{formatNumber(all.count)} قطعه در کاتالوگ</>}{covered.length > 0 && <>، ارسال به {toFa(covered.length)} استان</>}. فروشنده یا تعمیرکارید؟ <Link href="/cooperate" className="font-medium text-white underline underline-offset-4 hover:text-orange">درخواست همکاری بدهید</Link>
          </p>
        </div>
      </section>

      {taxonomy && taxonomy.brands.length > 0 && (
        <section className="border-b" aria-labelledby="brands">
          <div className="wrap flex items-center gap-6 py-6">
            <h2 id="brands" className="shrink-0 text-sm">برندهای قطعه</h2>
            <ul className="flex snap-x gap-3 overflow-x-auto pb-1" tabIndex={0} aria-label="فهرست برندها">
              {taxonomy.brands.map((b) => (
                <li key={b.id} className="shrink-0 snap-start"><Link href={`/products?brand=${b.id}`} className="flex h-14 min-w-32 items-center justify-center rounded-lg border px-5 font-bold text-navy transition-colors hover:border-navy/40 hover:bg-page">{b.logo ? <img src={b.logo} alt={b.name} className="max-h-9 max-w-28 object-contain" /> : b.name}</Link></li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {parents.length > 0 && (
        <section className="wrap py-20" aria-labelledby="categories">
          <div className="mb-8 flex items-end justify-between gap-4"><h2 id="categories" className="text-3xl">دسته‌های قطعات</h2><Link href="/products" className="text-sm font-medium text-navy underline underline-offset-4 hover:text-orange-deep">دیدن همهٔ قطعات</Link></div>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {parents.map((c) => {
              const children = taxonomy!.categories.filter((x) => x.parent === c.id);
              return (
                <li key={c.id}>
                  <Link href={`/products?category=${c.id}`} className="group relative block aspect-[4/3] overflow-hidden rounded-xl bg-navy">
                    {c.image && <img src={c.image} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />}
                    <span className="absolute inset-0 bg-linear-to-t from-navy-deep/90 via-navy-deep/35 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 p-4 text-white"><span className="block font-bold sm:text-lg">{c.name}</span><span className="mt-0.5 hidden truncate text-sm text-white/80 sm:block">{children.map((x) => x.name).join("، ")}</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {taxonomy && taxonomy.manufacturers.length > 0 && (
        <section className="wrap pb-20" aria-labelledby="makers">
          <h2 id="makers" className="mb-8 text-3xl">قطعه بر اساس خودرو</h2>
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {taxonomy.manufacturers.slice(0, 8).map((m) => (
              <li key={m.id} className="border-t-2 border-navy pt-4">
                <h3 className="flex h-10 items-center text-lg">{m.logo ? <img src={m.logo} alt={m.name} className="max-h-10 object-contain" /> : m.name}</h3>
                <ul className="mt-2">{taxonomy.vehicles.filter((v) => v.manufacturer === m.id).slice(0, 5).map((v) => <li key={v.id}><Link href={`/vehicles/${v.id}`} className="flex min-h-10 items-center justify-between border-b text-sm transition-colors hover:text-orange-deep">{v.name}<span className="text-xs text-muted">{toFa(v.product_count)} قطعه</span></Link></li>)}</ul>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-page" aria-labelledby="about">
        <div className="wrap grid gap-10 py-20 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-16">
          <div className="relative aspect-[4/5] max-h-[560px] w-full overflow-hidden rounded-xl"><Image src="/images/mechanic.jpg" alt="تعمیرکار با کمک‌فنر خودرو در دست" fill sizes="(min-width: 1024px) 480px, 100vw" className="object-cover object-[50%_40%]" /></div>
          <div>
            <h2 id="about" className="text-3xl">{settings["company.name"]} برای همکاران</h2>
            <p className="mt-4 max-w-2xl leading-8 whitespace-pre-line">{settings["company.about"] || "کار ما تأمین و پخش عمدهٔ لوازم یدکی است. مشتری ما فروشگاه یدکی و تعمیرگاه است، نه مصرف‌کنندهٔ نهایی؛ برای همین هر همکار حساب، قیمت و شرایط پرداخت خودش را دارد."}</p>
            <ol className="mt-8 grid gap-0">
              {STEPS.map(([title, text], i) => <li key={title} className="grid grid-cols-[2.5rem_1fr] border-t py-5"><span className="text-lg font-bold text-orange-deep">{toFa(i + 1)}</span><div><h3 className="text-base">{title}</h3><p className="mt-1 text-sm leading-7 text-muted">{text}</p></div></li>)}
            </ol>
            <Button asChild variant="navy" className="mt-4"><Link href="/about">آشنایی با شرکت</Link></Button>
          </div>
        </div>
      </section>

      <section className="wrap py-20" aria-labelledby="services">
        <h2 id="services" className="mb-8 text-3xl">خدمات برای دو گروه همکار</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {[
            { title: "فروشگاه‌های لوازم یدکی", items: ["قیمت فروشنده و تخفیف حجمی", "خرید اعتباری تا سقف تعیین‌شده", "ثبت و پیگیری چک", "صورتحساب و فاکتور قابل چاپ"], dark: true },
            { title: "تعمیرگاه‌ها و مراکز فنی", items: ["قیمت تعمیرکار", "سفارش سریع با کد قطعه از موبایل", "ارسال رسید پرداخت و دیدن نتیجهٔ بررسی", "پیگیری مرحله‌به‌مرحلهٔ سفارش"], dark: false },
          ].map((g) => (
            <div key={g.title} className={g.dark ? "rounded-xl bg-navy p-8 text-white" : "rounded-xl border bg-orange-soft p-8"}>
              <h3 className={g.dark ? "text-xl text-white" : "text-xl"}>{g.title}</h3>
              <ul className="mt-5 grid gap-3">{g.items.map((x) => <li key={x} className="flex gap-3"><span className="mt-3 h-0.5 w-4 shrink-0 bg-orange" aria-hidden />{x}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      {featured && featured.results.length > 0 && (
        <section className="bg-page" aria-labelledby="featured"><div className="wrap py-20">
          <h2 id="featured" className="mb-2 text-3xl">قطعات منتخب</h2>
          <p className="mb-8 text-muted">قیمت و موجودی بعد از ورود به حساب همکاری نمایش داده می‌شود.</p>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{featured.results.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}</ul>
        </div></section>
      )}

      {provinces && covered.length > 0 && (
        <section className="wrap py-20" aria-labelledby="network">
          <h2 id="network" className="mb-2 text-3xl">شبکهٔ پخش در {toFa(covered.length)} استان</h2>
          <p className="mb-8 max-w-2xl text-muted">همکار استان دیگری هستید؟ درخواست بدهید تا دربارهٔ ارسال به شهرتان تماس بگیریم.</p>
          <IranMap provinces={provinces} covered={covered} />
        </section>
      )}

      <section className="bg-navy text-white" aria-labelledby="contact">
        <div className="wrap grid gap-10 py-16 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 id="contact" className="text-3xl text-white">تماس و شروع همکاری</h2>
            <p className="mt-3 max-w-lg leading-8 text-white/80">پیش از ثبت درخواست سؤالی دارید؟ پیام بگذارید تا واحد فروش پاسخ بدهد.</p>
            <div className="mt-6 flex flex-wrap gap-3"><Button asChild><Link href="/cooperate">ثبت درخواست همکاری</Link></Button><Button asChild variant="onDark"><Link href="/contact">فرستادن پیام</Link></Button></div>
          </div>
          {contacts.length > 0 && <dl className="grid gap-4">{contacts.map((r) => <div key={r.label} className="border-t border-white/20 pt-3"><dt className="text-sm text-white/65">{r.label}</dt><dd className="mt-0.5">{r.href ? <a href={r.href} className="hover:underline"><bdi>{r.value}</bdi></a> : r.value}</dd></div>)}</dl>}
        </div>
      </section>
    </>
  );
}
