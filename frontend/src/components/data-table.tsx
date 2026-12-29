"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, download, type Params } from "@/lib/api/client";
import type { Page } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toEn, toFa } from "@/lib/format";
import { Button } from "./ui/button";
import { Checkbox, DateInput, Input, RemoteSelect, type RemoteSource, Select } from "./ui/controls";
import { Empty, ErrorState, Skeleton } from "./ui/display";

export type Column<T> = { key: string; header: string; cell: (row: T) => React.ReactNode; sort?: string; end?: boolean; /** Leads the card on phones. */ primary?: boolean; hideOnMobile?: boolean };
export type Filter =
  | { name: string; label: string; type: "select"; options: readonly (readonly [string, string])[] }
  | { name: string; label: string; type: "date" }
  | { name: string; label: string; type: "remote"; source: RemoteSource };

type Props<T> = {
  endpoint: string; columns: Column<T>[]; filters?: Filter[]; params?: Params; search?: string | false; ordering?: string; href?: (row: T) => string; onRow?: (row: T) => void;
  actions?: (row: T) => React.ReactNode; exportable?: boolean; empty?: string; emptyHint?: React.ReactNode; /** Separates the URL state of two tables on one page. */ id?: string;
  bulk?: (rows: T[], clear: () => void) => React.ReactNode; toolbar?: React.ReactNode; pageSize?: number;
};

export function DataTable<T extends { id: number | string }>({
  endpoint, columns, filters = [], params, search = "جستجو", ordering = "", href, onRow, actions, exportable = true, empty = "موردی برای نمایش نیست", emptyHint, id = "", bulk, toolbar, pageSize = 20,
}: Props<T>) {
  const url = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const name = (key: string) => (id ? `${id}.${key}` : key);
  const read = (key: string) => url.get(name(key)) ?? "";
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in changes)) next.delete(name("page"));
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(name(key), value);
      else next.delete(name(key));
    }
    window.history.replaceState(null, "", next.size ? `${pathname}?${next}` : pathname);
  };

  const page = Number(read("page")) || 1, size = Number(read("size")) || pageSize, sort = read("sort") || ordering;
  const active = Object.fromEntries(filters.map((f) => [f.name, read(f.name)]));
  const used = Object.values(active).filter(Boolean).length;
  const query: Params = { ...params, ...active, search: read("q"), ordering: sort };
  const [showFilters, setShowFilters] = useState(used > 0);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Record<string, T>>({});

  const { data, error, refetch, isPending, isPlaceholderData } = useQuery({
    queryKey: ["list", endpoint, query, page, size],
    queryFn: ({ signal }) => api<Page<T>>(endpoint, { params: { ...query, page, page_size: size }, signal }),
    // Keep the old rows while paging or filtering, but never show the rows of another list.
    placeholderData: (previous, last) => (last?.queryKey[1] === endpoint ? previous : undefined),
  });
  const rows = data?.results ?? [];
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / size));
  const chosen = Object.values(selected);

  const runExport = async () => {
    setExporting(true);
    try {
      await download(`${endpoint}export/`, query);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  };
  const toggle = (row: T) => setSelected((s) => {
    const next = { ...s };
    if (next[row.id]) delete next[row.id];
    else next[row.id] = row;
    return next;
  });
  /** The whole row opens the record with a mouse; the keyboard uses the link or button in the first column. */
  const open = (e: React.MouseEvent, row: T) => {
    // Clicks inside a dialog opened from this row bubble here through React.
    if (!e.currentTarget.contains(e.target as Node) || (e.target as HTMLElement).closest("a,button,input,select,label") || window.getSelection()?.toString()) return;
    if (href) router.push(href(row));
    else onRow?.(row);
  };
  const title = (c: Column<T>, row: T) => (href ? <Link href={href(row)} className="font-medium text-title hover:underline">{c.cell(row)}</Link> : onRow ? <button type="button" onClick={() => onRow(row)} className="text-start font-medium text-title hover:underline">{c.cell(row)}</button> : c.cell(row));
  const main = columns.find((c) => c.primary) ?? columns[0];

  return (
    <section className="surface min-w-0 overflow-hidden">
      {(search !== false || filters.length > 0 || toolbar || exportable) && <div className="flex flex-wrap items-center gap-2 border-b p-3">
        {search !== false && <SearchBox key={read("q") ? "s" : "e"} value={read("q")} placeholder={search} onChange={(q) => update({ q })} />}
        {filters.length > 0 && <Button variant="outline" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal />فیلتر{used > 0 && <span className="rounded bg-orange px-1.5 text-xs">{toFa(used)}</span>}</Button>}
        <div className="ms-auto flex flex-wrap gap-2">
          {toolbar}
          {exportable && <Button variant="outline" onClick={runExport} loading={exporting}>{!exporting && <Download />}خروجی اکسل</Button>}
        </div>
      </div>}
      {showFilters && filters.length > 0 && (
        <div className="grid gap-3 border-b bg-page/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
          {filters.map((f) => (
            <div key={f.name}>
              <span className="mb-1 block text-xs text-muted">{f.label}</span>
              {f.type === "select" ? (
                <Select aria-label={f.label} value={active[f.name]} onChange={(e) => update({ [f.name]: e.target.value })}><option value="">همه</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              ) : f.type === "date" ? <DateInput aria-label={f.label} value={active[f.name]} onChange={(v) => update({ [f.name]: v })} />
                : <RemoteSelect aria-label={f.label} source={f.source} value={active[f.name]} onChange={(v) => update({ [f.name]: v })} clearable placeholder="همه" />}
            </div>
          ))}
          {used > 0 && <Button variant="ghost" className="self-end justify-self-start" onClick={() => update(Object.fromEntries(filters.map((f) => [f.name, ""])))}>حذف فیلترها</Button>}
        </div>
      )}
      {bulk && chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b bg-orange-soft px-4 py-2.5 text-sm"><span>{toFa(chosen.length)} مورد انتخاب شده</span>{bulk(chosen, () => setSelected({}))}<Button variant="ghost" size="sm" onClick={() => setSelected({})}>لغو انتخاب</Button></div>
      )}
      {error ? <ErrorState error={error} retry={refetch} /> : isPending ? (
        <div className="grid gap-3 p-4" role="status" aria-label="در حال بارگذاری">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
      ) : rows.length === 0 ? <Empty title={used || read("q") ? "با این جستجو و فیلتر موردی پیدا نشد" : empty}>{!used && !read("q") && emptyHint}</Empty> : (
        <div className={cn("transition-opacity", isPlaceholderData && "opacity-60")}>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead className="bg-page/70 text-xs text-muted">
                <tr>
                  {bulk && <th className="w-10 ps-4"><input type="checkbox" className="size-4 accent-navy" aria-label="انتخاب همهٔ این صفحه" checked={rows.every((r) => selected[r.id])}
                    onChange={(e) => setSelected((s) => { const next = { ...s }; for (const r of rows) { if (e.target.checked) next[r.id] = r; else delete next[r.id]; } return next; })} /></th>}
                  {columns.map((c) => (
                    <th key={c.key} scope="col" className={cn("px-4 py-2.5 text-start font-medium whitespace-nowrap", c.end && "text-end")} aria-sort={c.sort ? (sort === c.sort ? "ascending" : sort === `-${c.sort}` ? "descending" : "none") : undefined}>
                      {c.sort ? (
                        <button type="button" className="inline-flex items-center gap-1 hover:text-title" onClick={() => update({ sort: sort === `-${c.sort}` ? c.sort! : `-${c.sort}` })}>
                          {c.header}{sort === c.sort ? <ArrowUp className="size-3.5" /> : sort === `-${c.sort}` ? <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                        </button>
                      ) : c.header}
                    </th>
                  ))}
                  {actions && <th className="w-px px-4"><span className="sr-only">عملیات</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.id} onClick={(e) => open(e, row)} className={cn("transition-colors hover:bg-page/60", (href || onRow) && "cursor-pointer")}>
                    {bulk && <td className="ps-4"><input type="checkbox" className="size-4 accent-navy" aria-label="انتخاب ردیف" checked={Boolean(selected[row.id])} onChange={() => toggle(row)} /></td>}
                    {columns.map((c) => <td key={c.key} className={cn("px-4 py-3", c.end && "nums text-end whitespace-nowrap")}>{c === main ? title(c, row) : c.cell(row)}</td>)}
                    {actions && <td className="px-4 py-2"><div className="flex justify-end gap-1">{actions(row)}</div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y md:grid md:grid-cols-2 md:gap-x-6 lg:hidden">
            {rows.map((row) => (
              <li key={row.id} onClick={(e) => open(e, row)} className="p-4">
                <div className="flex items-start gap-3">
                  {bulk && <Checkbox label={<span className="sr-only">انتخاب</span>} checked={Boolean(selected[row.id])} onChange={() => toggle(row)} className="min-h-0 pt-1" />}
                  <div className="min-w-0 flex-1">
                    <div className="mb-2">{title(main, row)}</div>
                    <dl className="grid gap-1.5 text-sm">
                      {columns.filter((c) => c !== main && !c.hideOnMobile).map((c) => <div key={c.key} className="flex justify-between gap-4"><dt className="shrink-0 text-muted">{c.header}</dt><dd className="nums min-w-0 text-end">{c.cell(row)}</dd></div>)}
                    </dl>
                    {actions && <div className="mt-3 flex flex-wrap gap-2">{actions(row)}</div>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {data && data.count > 0 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted">
          <span className="nums">{formatNumber((page - 1) * size + 1)} تا {formatNumber(Math.min(page * size, data.count))} از {formatNumber(data.count)}</span>
          <div className="flex items-center gap-2">
            <label className="hidden items-center gap-2 sm:flex">تعداد در صفحه<span className="w-20"><Select className="h-9" value={size} onChange={(e) => update({ size: e.target.value })}>{[10, 20, 50, 100].map((n) => <option key={n} value={n}>{toFa(n)}</option>)}</Select></span></label>
            <Button variant="outline" size="iconSm" aria-label="صفحهٔ قبل" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}><ChevronRight /></Button>
            <span className="nums">{toFa(page)} از {toFa(pages)}</span>
            <Button variant="outline" size="iconSm" aria-label="صفحهٔ بعد" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}><ChevronLeft /></Button>
          </div>
        </footer>
      )}
    </section>
  );
}

export function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  const [text, setText] = useState(value);
  const latest = useRef(onChange);
  useEffect(() => { latest.current = onChange; });
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => latest.current(toEn(text).trim()), 350);
    return () => clearTimeout(timer);
  }, [text, value]);
  return (
    <span className={cn("relative block w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="ps-9" />
    </span>
  );
}
