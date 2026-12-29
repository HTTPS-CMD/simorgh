"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SearchBox } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/controls";
import { Empty, ErrorState, Skeleton } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { Page, Taxonomy } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toFa } from "@/lib/format";

const KEYS = ["search", "category", "brand", "manufacturer", "vehicle", "in_stock"] as const;
const SIZE = 24;

/** Filterable product list. The filters live in the URL, so a result can be shared. */
export function CatalogBrowser<T extends { id: number }>({ endpoint, taxonomy, initial, render, withStock }: {
  endpoint: string; taxonomy: Taxonomy; initial?: Page<T> | null; render: (product: T) => React.ReactNode; withStock?: boolean;
}) {
  const url = useSearchParams();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const values = Object.fromEntries(KEYS.map((k) => [k, url.get(k) ?? ""])) as Record<(typeof KEYS)[number], string>;
  const page = Number(url.get("page")) || 1;
  const [first] = useState(url.toString());
  const set = (changes: Partial<Record<string, string>>) => {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in changes)) next.delete("page");
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    window.history.pushState(null, "", next.size ? `${path}?${next}` : path);
  };
  const { data, error, isPending, isPlaceholderData, refetch } = useQuery({
    queryKey: ["catalog", endpoint, values, page], queryFn: ({ signal }) => api<Page<T>>(endpoint, { params: { ...values, page, page_size: SIZE }, signal }),
    placeholderData: keepPreviousData, initialData: initial && url.toString() === first ? initial : undefined,
  });
  const parents = taxonomy.categories.filter((c) => c.parent === null);
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / SIZE));
  const labels: [string, string][] = [
    ["category", taxonomy.categories.find((c) => String(c.id) === values.category)?.name ?? ""], ["brand", taxonomy.brands.find((b) => String(b.id) === values.brand)?.name ?? ""],
    ["manufacturer", taxonomy.manufacturers.find((m) => String(m.id) === values.manufacturer)?.name ?? ""], ["vehicle", taxonomy.vehicles.find((v) => String(v.id) === values.vehicle)?.name ?? ""],
  ];
  const models = taxonomy.vehicles.filter((v) => !values.manufacturer || String(v.manufacturer) === values.manufacturer);
  const field = "mb-1.5 block text-sm font-medium text-navy";
  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:items-start">
      <aside className={cn("grid gap-4 rounded-xl border bg-white p-5 lg:sticky lg:top-24", !open && "hidden lg:grid")} aria-label="فیلتر قطعات">
        <label><span className={field}>دسته</span><Select value={values.category} onChange={(e) => set({ category: e.target.value })}><option value="">همهٔ دسته‌ها</option>
          {parents.map((p) => <optgroup key={p.id} label={p.name}><option value={p.id}>همهٔ {p.name}</option>{taxonomy.categories.filter((c) => c.parent === p.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</Select></label>
        <label><span className={field}>برند قطعه</span><Select value={values.brand} onChange={(e) => set({ brand: e.target.value })}><option value="">همهٔ برندها</option>{taxonomy.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></label>
        <label><span className={field}>خودروساز</span><Select value={values.manufacturer} onChange={(e) => set({ manufacturer: e.target.value, vehicle: "" })}><option value="">همه</option>{taxonomy.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></label>
        <label><span className={field}>مدل خودرو</span><Select value={values.vehicle} onChange={(e) => set({ vehicle: e.target.value })}><option value="">همهٔ مدل‌ها</option>{models.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select></label>
        {withStock && <Checkbox label="فقط کالای موجود" checked={values.in_stock === "true"} onChange={(e) => set({ in_stock: e.target.checked ? "true" : "" })} />}
      </aside>
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchBox key={values.search ? "s" : "e"} value={values.search} onChange={(search) => set({ search })} placeholder="جستجو با نام یا کد قطعه" className="min-w-0 flex-1 sm:w-auto" />
          <Button variant="outline" className="lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal />فیلتر</Button>
        </div>
        <div className="mb-4 flex min-h-8 flex-wrap items-center gap-2 text-sm">
          <span className="text-muted" role="status">{data ? `${formatNumber(data.count)} قطعه` : "در حال جستجو…"}</span>
          {labels.filter(([, l]) => l).map(([k, l]) => <button key={k} type="button" onClick={() => set({ [k]: "" })} className="flex min-h-8 items-center gap-1 rounded-md bg-navy/7 px-2.5 text-navy hover:bg-navy/12">{l}<X className="size-3.5" aria-label="حذف فیلتر" /></button>)}
        </div>
        {error ? <ErrorState error={error} retry={refetch} /> : isPending ? <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-56" />)}</div>
          : data.results.length === 0 ? <div className="rounded-xl border bg-white"><Empty title="قطعه‌ای با این مشخصات پیدا نشد">کد را بدون فاصله بنویسید یا یکی از فیلترها را بردارید.</Empty></div>
            : <ul className={cn("grid grid-cols-2 gap-3 transition-opacity sm:gap-4 xl:grid-cols-3", isPlaceholderData && "opacity-60")}>{data.results.map((p) => <li key={p.id}>{render(p)}</li>)}</ul>}
        {pages > 1 && <nav aria-label="صفحه‌ها" className="mt-8 flex items-center justify-center gap-3 text-sm"><Button variant="outline" disabled={page <= 1} onClick={() => { set({ page: String(page - 1) }); scrollTo(0, 0); }}>قبلی</Button><span>{toFa(page)} از {toFa(pages)}</span><Button variant="outline" disabled={page >= pages} onClick={() => { set({ page: String(page + 1) }); scrollTo(0, 0); }}>بعدی</Button></nav>}
      </div>
    </div>
  );
}
