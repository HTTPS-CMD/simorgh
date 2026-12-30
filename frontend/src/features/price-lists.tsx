"use client";
import { ChevronLeft, FileSpreadsheet, Search } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { type Column, DataTable } from "@/components/data-table";
import { order } from "@/components/motion/order";
import { type NavItem } from "@/components/panel/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";
import { Empty, ErrorState, Ltr, PageHeader, PageSkeleton } from "@/components/ui/display";
import type { PortalProduct, Taxonomy } from "@/lib/api/types";
import { fromUrl } from "@/lib/catalog";
import { formatDate, toEn, toFa } from "@/lib/format";
import { CartControl, PriceTag, Stock } from "./catalog/buy";
import { useTaxonomy } from "./catalog/taxonomy";

type Brand = Taxonomy["brands"][number];
const listName = (b: { name: string }) => `لیست قیمت ${b.name}`;
export const updatedAt = (at?: string | null) => (at ? `به‌روزرسانی ${formatDate(at)}` : "");

/** Every brand is one price list. The ones picked in the panel get their own line in the menu, the rest are behind "all". */
export function usePriceListMenu(base: "/portal" | "/admin", need: string[]): NavItem {
  const { taxonomy } = useTaxonomy();
  const picked = (taxonomy?.brands ?? []).filter((b) => b.in_price_menu && b.product_count > 0);
  return { label: "لیست قیمت", children: [
    { label: "همهٔ لیست‌های قیمت", href: `${base}/price-lists`, need },
    ...picked.map((b) => ({ label: listName(b), href: `${base}/price-lists/${base === "/admin" ? b.id : encodeURIComponent(b.slug)}`, need })),
  ] };
}

function ListCard({ brand: b, i }: { brand: Brand; i: number }) {
  return (
    <li className="enter min-w-0" style={order(Math.min(i, 12))}>
      <Link href={`/portal/price-lists/${encodeURIComponent(b.slug)}`} className="group surface flex h-full items-center gap-4 p-4 transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-lift">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-navy/8 text-title transition-colors group-hover:bg-orange group-hover:text-on-orange">{b.logo ? <img src={b.logo} alt="" className="max-h-9 max-w-9 object-contain" /> : <FileSpreadsheet className="size-5.5" strokeWidth={1.6} aria-hidden />}</span>
        <span className="min-w-0 flex-1"><span className="block truncate font-extrabold text-title">{listName(b)}</span><span className="nums block text-xs text-muted">{[`${toFa(b.product_count)} کالا`, updatedAt(b.price_list_at)].filter(Boolean).join("، ")}</span></span>
        <ChevronLeft className="size-4.5 shrink-0 text-muted transition-transform group-hover:-translate-x-1" aria-hidden />
      </Link>
    </li>
  );
}

export function PortalPriceLists() {
  const { taxonomy, error, refetch } = useTaxonomy();
  const [text, setText] = useState("");
  if (!taxonomy) return error ? <ErrorState error={error} retry={refetch} /> : <PageSkeleton />;
  const fold = (s: string) => toEn(s).toLowerCase().replaceAll("آ", "ا").replaceAll("ي", "ی").replaceAll("ك", "ک").replace(/[\s\u200c]+/g, "");
  const all = taxonomy.brands.filter((b) => b.product_count > 0), found = all.filter((b) => fold(b.name).includes(fold(text)));
  const picked = text ? [] : found.filter((b) => b.in_price_menu), rest = text ? found : found.filter((b) => !b.in_price_menu);
  const grid = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <>
      <PageHeader title="لیست قیمت برندها" description="هر برند لیست قیمت خودش را دارد. قیمت‌ها همان قیمت حساب شماست." />
      <div className="relative mb-6 max-w-md"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden /><Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="نام برند" aria-label="جستجوی برند" className="ps-9" /></div>
      {picked.length > 0 && <ul className={grid}>{picked.map((b, i) => <ListCard key={b.id} brand={b} i={i} />)}</ul>}
      {rest.length > 0 && <>{picked.length > 0 && <h2 className="mt-10 mb-4 text-xl">برندهای دیگر</h2>}<ul className={grid}>{rest.map((b, i) => <ListCard key={b.id} brand={b} i={i} />)}</ul></>}
      {found.length === 0 && <div className="surface"><Empty title={text ? "برندی با این نام پیدا نشد" : "هنوز لیست قیمتی ثبت نشده است"} /></div>}
    </>
  );
}

const COLUMNS: Column<PortalProduct>[] = [
  { key: "name", header: "کالا", primary: true, sort: "name", cell: (p) => p.name }, { key: "sku", header: "کد", sort: "sku", cell: (p) => <Ltr>{p.sku}</Ltr> },
  { key: "tech", header: "مشخصهٔ فنی", cell: (p) => (p.technical_code ? <Ltr>{p.technical_code}</Ltr> : "-"), hideOnMobile: true }, { key: "unit", header: "واحد", cell: (p) => p.unit, hideOnMobile: true },
  { key: "pack", header: "در بسته", cell: (p) => (p.pack_info ? toFa(p.pack_info) : "-") }, { key: "stock", header: "موجودی", cell: (p) => <Stock product={p} /> }, { key: "price", header: "قیمت شما", end: true, cell: (p) => <PriceTag product={p} /> },
];

export function PortalPriceList() {
  const slug = fromUrl(useParams<{ slug: string }>().slug), { taxonomy, error, refetch } = useTaxonomy();
  if (!taxonomy) return error ? <ErrorState error={error} retry={refetch} /> : <PageSkeleton />;
  const brand = taxonomy.brands.find((b) => b.slug === slug), crumbs = [{ label: "لیست قیمت برندها", href: "/portal/price-lists" }];
  if (!brand) return <div className="surface"><Empty title="این لیست قیمت پیدا نشد"><Button asChild className="mt-3"><Link href="/portal/price-lists">همهٔ لیست‌ها</Link></Button></Empty></div>;
  const groups = taxonomy.categories.filter((c) => c.product_count > 0).map((c) => [String(c.id), c.name] as const);
  return (
    <>
      <title>{`${listName(brand)} | ایرانیان پارت سیمرغ`}</title>
      <PageHeader title={listName(brand)} crumbs={[...crumbs, { label: brand.name }]} description={[`${toFa(brand.product_count)} کالا`, updatedAt(brand.price_list_at)].filter(Boolean).join("، ")}><Button asChild variant="outline"><Link href={`/portal/products?brand=${brand.id}`}>نمایش کارتی</Link></Button></PageHeader>
      <DataTable<PortalProduct> key={brand.id} endpoint="portal/products/" params={{ brand: brand.id }} columns={COLUMNS} ordering="name" pageSize={50} search="نام، کد یا مشخصهٔ فنی" href={(p) => `/portal/products/${p.id}`} empty="این لیست هنوز کالایی ندارد"
        filters={[{ name: "in_stock", label: "موجودی", type: "select", options: [["true", "فقط موجود"]] }, { name: "category", label: "گروه کالا", type: "select", options: groups }]}
        actions={(p) => <div className="w-36"><CartControl product={p} /></div>} />
      <p className="mt-4 text-sm text-muted">قیمت و موجودی ممکن است تغییر کند. ملاک نهایی، سفارش تأییدشدهٔ واحد فروش است.</p>
    </>
  );
}
