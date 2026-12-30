"use client";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LayoutGrid, Rows3, SlidersHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { order } from "@/components/motion/order";
import { SPRING } from "@/components/motion/presets";
import { SearchBox } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/controls";
import { Empty, ErrorState, Skeleton } from "@/components/ui/display";
import { Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toEn, toFa } from "@/lib/format";
import { useIsApproved } from "../cart";
import { type AnyProduct, ProductCard, ProductRow } from "./product-card";

export type VehicleCategory = { id: number; name: string; parent: string | null; product_count: number };
const KEYS = ["search", "category", "brand", "manufacturer", "vehicle", "in_stock", "ordering"] as const;
type Key = (typeof KEYS)[number];
type Values = Record<Key, string>;
/** A landing page of one category or brand: that filter is always on and not offered. */
type Fixed = Partial<Record<"category" | "brand", string>>;
type Change = (changes: Partial<Record<Key | "page" | "view", string>>) => void;
const SIZE = 24;
const SORTS = [["", "تازه‌ترین"], ["name", "نام، الف تا ی"], ["-name", "نام، ی تا الف"], ["sku", "کد قطعه"]] as const;

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <fieldset className="border-t border-line/70 pt-5 first:border-0 first:pt-0"><legend className="float-start mb-2 w-full font-extrabold text-title">{title}</legend><div className="clear-both">{children}</div></fieldset>;
}
/** One choice in the category tree; the highlight slides to the active one. */
function Choice({ on, onPick, label, count, group, inset }: { on: boolean; onPick: () => void; label: string; count?: number; group: string; inset?: boolean }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cn("relative flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-start text-sm transition-colors", inset && "ps-6", on ? "font-bold text-white" : "hover:bg-page")}>
      {on && <motion.span layoutId={group} transition={SPRING.soft} className="absolute inset-0 rounded-xl bg-navy" aria-hidden />}
      <span className="relative">{label}</span>{count !== undefined && <span className={cn("nums relative text-xs", on ? "text-white/75" : "text-muted")}>{toFa(count)}</span>}
    </button>
  );
}

const FEW = 12;
/** A catalogue can have hundreds of brands: the first ones and the picked ones are shown, a search finds the rest. */
function BrandChoice({ brands, picked, toggle }: { brands: Taxonomy["brands"]; picked: string[]; toggle: (id: string) => void }) {
  const [text, setText] = useState(""), term = toEn(text).trim().toLowerCase().replaceAll("آ", "ا");
  const shown = term ? brands.filter((b) => b.name.toLowerCase().replaceAll("آ", "ا").includes(term)).slice(0, 40) : brands.filter((b, i) => i < FEW || picked.includes(String(b.id)));
  return (
    <>
      {brands.length > FEW && <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={`جستجو در ${toFa(brands.length)} برند`} aria-label="جستجوی برند" className="mb-2" />}
      <div className="grid">{shown.map((b) => <Checkbox key={b.id} label={b.name} className="min-h-10" checked={picked.includes(String(b.id))} onChange={() => toggle(String(b.id))} />)}</div>
      {shown.length === 0 && <p className="py-2 text-sm text-muted">برندی پیدا نشد.</p>}
    </>
  );
}

function Filters({ taxonomy, values, set, categories, scoped, priced, place, fixed }: { taxonomy: Taxonomy; values: Values; set: Change; categories?: VehicleCategory[] | null; scoped: boolean; priced: boolean; place: string; fixed: Fixed }) {
  const brands = values.brand ? values.brand.split(",") : [];
  const toggle = (id: string) => set({ brand: (brands.includes(id) ? brands.filter((b) => b !== id) : [...brands, id]).join(",") });
  const chosen = taxonomy.categories.find((c) => String(c.id) === values.category), open = chosen?.parent ?? chosen?.id;
  const pick = (id: string | number) => set({ category: String(id) === values.category ? "" : String(id) });
  const group = `category-${place}`;
  return (
    <div className="grid gap-5">
      {priced && <Group title="موجودی"><Checkbox label="فقط کالای موجود" checked={values.in_stock === "true"} onChange={(e) => set({ in_stock: e.target.checked ? "true" : "" })} /></Group>}
      {!scoped && (
        <Group title="خودرو">
          <div className="grid gap-2">
            <Select aria-label="خودروساز" value={values.manufacturer} onChange={(e) => set({ manufacturer: e.target.value, vehicle: "" })}><option value="">همهٔ خودروسازها</option>{taxonomy.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
            <Select aria-label="مدل خودرو" value={values.vehicle} onChange={(e) => set({ vehicle: e.target.value })}><option value="">همهٔ مدل‌ها</option>{taxonomy.vehicles.filter((v) => !values.manufacturer || String(v.manufacturer) === values.manufacturer).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
          </div>
        </Group>
      )}
      {!fixed.category && <Group title="دستهٔ قطعه">
        <Choice group={group} on={!values.category} onPick={() => set({ category: "" })} label="همهٔ دسته‌ها" />
        {scoped ? (categories ? categories.map((c) => <Choice key={c.id} group={group} on={String(c.id) === values.category} onPick={() => pick(c.id)} label={c.name} count={c.product_count} />) : <Skeleton className="mt-1 h-60" />)
          : taxonomy.categories.filter((c) => c.parent === null).map((c) => (
            <div key={c.id}><Choice group={group} on={String(c.id) === values.category} onPick={() => pick(c.id)} label={c.name} />
              {open === c.id && taxonomy.categories.filter((x) => x.parent === c.id).map((x, i) => <div key={x.id} className="enter" style={order(i)}><Choice inset group={group} on={String(x.id) === values.category} onPick={() => pick(x.id)} label={x.name} count={x.product_count} /></div>)}</div>
          ))}
      </Group>}
      {!fixed.brand && <Group title="برند قطعه"><BrandChoice brands={taxonomy.brands.filter((b) => b.product_count > 0 || brands.includes(String(b.id)))} picked={brands} toggle={toggle} /></Group>}
    </div>
  );
}

/** Filterable product list. Search, filters, order, page and view live in the URL, so a result survives refresh and can be shared. */
export function ProductBrowser({ taxonomy, vehicle, initial, categories, portal, fixed = {} }: {
  taxonomy: Taxonomy; /** Limits the list to one vehicle. */ vehicle?: number; initial?: Page<Schema["PublicProduct"]> | null; categories?: VehicleCategory[] | null; portal?: boolean; fixed?: Fixed;
}) {
  const url = useSearchParams(), path = usePathname();
  const approved = useIsApproved(), priced = portal || approved;
  const [drawer, setDrawer] = useState(false);
  const [first] = useState(url.toString());
  const values = Object.fromEntries(KEYS.map((k) => [k, url.get(k) ?? ""])) as Values;
  const page = Math.max(1, Number(url.get("page")) || 1), list = url.get("view") === "list";
  const set: Change = (changes) => {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in changes) && !("view" in changes)) next.delete("page");
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    window.history.pushState(null, "", next.size ? `${path}?${next}` : path);
  };
  const turn = (to: number) => { set({ page: to > 1 ? String(to) : "" }); document.getElementById("results")?.scrollIntoView({ block: "start" }); };

  const endpoint = priced ? "portal/products/" : "public/products/", scope = { ...values, ...(vehicle ? { vehicle: String(vehicle) } : {}), ...fixed };
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ["catalog", endpoint, scope, page], queryFn: ({ signal }) => api<Page<AnyProduct>>(endpoint, { params: { ...scope, page, page_size: SIZE }, signal }),
    // After sign-in is confirmed the priced list replaces the public one in place, without an empty moment.
    placeholderData: (previous) => previous ?? (initial && url.toString() === first ? initial : undefined), initialData: !priced && initial && url.toString() === first ? initial : undefined,
  });
  const own = useQuery({ queryKey: ["vehicle-categories", vehicle], queryFn: () => api<VehicleCategory[]>(`public/vehicles/${vehicle}/categories/`), enabled: Boolean(vehicle), initialData: categories ?? undefined });
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / SIZE));
  const named = <T extends { id: number; name: string }>(rows: T[], id: string) => rows.find((r) => String(r.id) === id)?.name ?? "";
  const chips = ([
    ["category", named(taxonomy.categories, values.category), ""],
    ...values.brand.split(",").filter(Boolean).map((b) => ["brand", named(taxonomy.brands, b), values.brand.split(",").filter((x) => x !== b).join(",")]),
    ...(vehicle ? [] : [["manufacturer", named(taxonomy.manufacturers, values.manufacturer), ""], ["vehicle", named(taxonomy.vehicles, values.vehicle), ""]]),
    ...(priced && values.in_stock ? [["in_stock", "فقط موجود", ""]] : []),
  ] as [Key, string, string][]).filter(([, label]) => label);
  const reset = () => set({ category: "", brand: "", in_stock: "", search: "", ...(vehicle ? {} : { manufacturer: "", vehicle: "" }) });
  const filters = (place: string) => <Filters taxonomy={taxonomy} values={values} set={set} categories={own.data} scoped={Boolean(vehicle)} priced={Boolean(priced)} place={place} fixed={fixed} />;
  const grid = "grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start xl:gap-8">
      <aside aria-label="فیلتر قطعات" className="surface hidden max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain p-5 [scrollbar-width:thin] lg:sticky lg:top-22 lg:block">{filters("side")}</aside>
      <div id="results" className="scroll-mt-24">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox key={values.search ? "s" : "e"} value={values.search} onChange={(search) => set({ search })} placeholder="جستجو با نام یا کد قطعه" className="min-w-0 flex-[1_1_100%] sm:w-auto sm:flex-1" />
          <Button variant="outline" className="flex-1 px-3 sm:flex-none sm:px-4 lg:hidden" onClick={() => setDrawer(true)}><SlidersHorizontal />فیلتر{chips.length > 0 && <span className="nums grid size-5 place-items-center rounded-full bg-orange text-xs font-bold text-on-orange">{toFa(chips.length)}</span>}</Button>
          <span className="min-w-0 flex-1 sm:w-40 sm:flex-none"><Select aria-label="مرتب‌سازی" value={values.ordering} onChange={(e) => set({ ordering: e.target.value })}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></span>
          <div role="group" aria-label="نوع نمایش" className="flex h-11 rounded-xl bg-card p-1 shadow-card">
            {([["", "نمایش کارتی", LayoutGrid], ["list", "نمایش فهرستی", Rows3]] as const).map(([view, label, Icon]) => {
              const on = list === (view === "list");
              return <button key={label} type="button" aria-label={label} aria-pressed={on} onClick={() => set({ view })} className={cn("relative grid w-10 place-items-center rounded-lg transition-colors", on ? "text-white" : "text-muted hover:text-title")}>{on && <motion.span layoutId="view" transition={SPRING.press} className="absolute inset-0 rounded-lg bg-navy" aria-hidden />}<Icon className="relative size-4.5" aria-hidden /></button>;
            })}
          </div>
        </div>
        <div className="mb-4 flex min-h-9 flex-wrap items-center gap-2 text-sm">
          <span className="me-1 font-bold text-title" role="status">{data ? `${formatNumber(data.count)} قطعه` : "در حال جستجو…"}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            {chips.map(([key, label, rest]) => (
              <motion.button layout key={`${key}-${label}`} type="button" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={SPRING.press} onClick={() => set({ [key]: rest })} aria-label={`حذف فیلتر ${label}`} className="flex min-h-9 items-center gap-1.5 rounded-full bg-navy/8 ps-3.5 pe-2.5 text-title transition-colors hover:bg-navy/14">{label}<X className="size-3.5" aria-hidden /></motion.button>
            ))}
            {chips.length > 1 && <motion.button layout key="all" type="button" onClick={reset} className="min-h-9 px-2 font-medium text-muted underline underline-offset-4 hover:text-title">حذف همه</motion.button>}
          </AnimatePresence>
        </div>

        {error ? <div className="surface"><ErrorState error={error} retry={refetch} /></div>
          : isPending ? <div className={list ? "grid gap-3" : grid} role="status" aria-label="در حال بارگذاری">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className={list ? "h-32 rounded-2xl" : "aspect-[3/4] rounded-2xl"} />)}</div>
            : data.results.length === 0 ? <div className="surface enter"><Empty title={chips.length || values.search ? "قطعه‌ای با این مشخصات پیدا نشد" : "هنوز قطعه‌ای ثبت نشده است"}>{chips.length || values.search ? <>کد را بدون فاصله بنویسید یا فیلترها را بردارید.<Button variant="outline" size="sm" className="mx-auto mt-4 flex" onClick={reset}>حذف جستجو و فیلترها</Button></> : null}</Empty></div>
              : <ul key={`${JSON.stringify(scope)}${page}${list}`} className={cn("transition-opacity duration-200", list ? "grid gap-3" : grid, isPlaceholderData && "opacity-55")}>{data.results.map((p, i) => <li key={p.id} className="enter min-w-0" style={order(i)}>{list ? <ProductRow product={p} vehicle={vehicle} /> : <ProductCard product={p} vehicle={vehicle} eager={i < 4} />}</li>)}</ul>}

        {pages > 1 && data && (
          <nav aria-label="صفحه‌ها" className="mt-10 flex items-center justify-center gap-1.5">
            <Button variant="outline" size="icon" aria-label="صفحهٔ قبلی" disabled={page <= 1} onClick={() => turn(page - 1)}><ChevronRight /></Button>
            {Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1).map((n, i, all) => (
              <span key={n} className="flex items-center gap-1.5">{i > 0 && n - all[i - 1] > 1 && <span className="px-1 text-muted" aria-hidden>…</span>}
                <Button variant={n === page ? "navy" : "ghost"} size="icon" aria-label={`صفحهٔ ${toFa(n)}`} aria-current={n === page ? "page" : undefined} onClick={() => turn(n)}>{toFa(n)}</Button></span>
            ))}
            <Button variant="outline" size="icon" aria-label="صفحهٔ بعدی" disabled={page >= pages} onClick={() => turn(page + 1)}><ChevronLeft /></Button>
          </nav>
        )}
      </div>
      <Dialog open={drawer} onOpenChange={setDrawer} title="فیلتر قطعات" size="sm" light footer={<div className="grid grid-cols-[auto_1fr] gap-2"><Button variant="outline" onClick={reset} disabled={!chips.length}>حذف همه</Button><Button onClick={() => setDrawer(false)}>{data ? `دیدن ${formatNumber(data.count)} قطعه` : "دیدن قطعات"}</Button></div>}>{filters("sheet")}</Dialog>
    </div>
  );
}
