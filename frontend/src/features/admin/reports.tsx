"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput, RemoteSelect, Select } from "@/components/ui/controls";
import { Card, Empty, ErrorState, PageHeader, PageSkeleton, Stat, StatGrid } from "@/components/ui/display";
import { api, download } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber, toFa } from "@/lib/format";
import { addDays, todayIso } from "@/lib/jalali";
import { useMoney } from "@/lib/session";
import { Chart } from "./charts";
import { CUSTOMER_TYPES, SOURCES } from "./sources";

type Info = { key: string; title: string; group: string; filters: string[] };
type Cell = string | number | null;
type Report = { key: string; title: string; start: string; end: string; columns: { key: string; title: string; type: string }[]; rows: Record<string, Cell>[]; summary: { title: string; value: string; type: string }[]; chart: { type: string; x: string; y: string } | null };
const useReports = () => useQuery({ queryKey: ["reports"], queryFn: () => api<Info[]>("admin/reports/"), staleTime: 300_000 });

export function Reports() {
  const { data, error, refetch } = useReports();
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  return <><PageHeader title="گزارش‌ها" description="همهٔ رقم‌ها از سفارش‌ها، انبار و دفتر حساب خوانده می‌شود و خروجی اکسل و PDF دارد." /><div className="grid gap-4 md:grid-cols-2">{[...new Set(data.map((r) => r.group))].map((group) => <Card key={group} title={group} flush><ul className="divide-y text-sm">{data.filter((r) => r.group === group).map((r) => <li key={r.key}><Link href={`/admin/reports/${r.key}`} className="block px-5 py-3 transition-colors hover:bg-page">{r.title}</Link></li>)}</ul></Card>)}</div></>;
}

const FILTERS: Record<string, { label: string; source: (typeof SOURCES)[keyof typeof SOURCES] }> = { customer: { label: "مشتری", source: SOURCES.customer }, brand: { label: "برند", source: SOURCES.brand }, product: { label: "کالا", source: SOURCES.product }, category: { label: "دسته", source: SOURCES.category }, department: { label: "دپارتمان", source: SOURCES.department } };
export function ReportPage() {
  const { key } = useParams<{ key: string }>();
  const { money, unitLabel } = useMoney();
  const url = useSearchParams();
  const path = usePathname();
  const [busy, setBusy] = useState("");
  const info = useReports().data?.find((r) => r.key === key);
  const names = ["start", "end", "customer", "customer_type", "brand", "product", "category", "department"];
  const params = Object.fromEntries(names.map((n) => [n, url.get(n) ?? ""]));
  const set = (change: Record<string, string>) => { const next = new URLSearchParams(window.location.search); for (const [k, v] of Object.entries(change)) if (v) next.set(k, v); else next.delete(k); window.history.replaceState(null, "", next.size ? `${path}?${next}` : path); };
  const { data: r, error, refetch, isFetching } = useQuery({ queryKey: ["report", key, params], queryFn: () => api<Report>(`admin/reports/${key}/`, { params }), placeholderData: keepPreviousData });
  const get = async (output: string) => { setBusy(output); try { await download(`admin/reports/${key}/`, { ...params, output }); } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); } };
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!r) return <PageSkeleton />;
  const show = (v: Cell | undefined, type: string, label = false) => (v === null || v === undefined || v === "" ? "-" : type === "money" ? money(v, label) : type === "number" ? formatNumber(v) : /^\d{4}-\d\d-\d\d/.test(String(v)) ? formatDate(String(v)) : toFa(v));
  const today = todayIso(), y = r.chart && r.columns.find((c) => c.key === r.chart!.y);
  const numeric = (t: string) => t === "money" || t === "number";
  return (
    <>
      <PageHeader title={r.title} crumbs={[{ label: "گزارش‌ها", href: "/admin/reports" }, { label: info?.group ?? "" }]} description={`${formatDate(r.start)} تا ${formatDate(r.end)}`}><Button variant="outline" loading={busy === "xlsx"} onClick={() => get("xlsx")}>{busy !== "xlsx" && <FileSpreadsheet />}اکسل</Button><Button variant="outline" loading={busy === "pdf"} onClick={() => get("pdf")}>{busy !== "pdf" && <FileDown />}PDF</Button></PageHeader>
      <div className={cn("grid gap-4 transition-opacity", isFetching && "opacity-60")}>
        <div className="grid items-end gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><span className="mb-1 block text-xs text-muted">از تاریخ</span><DateInput aria-label="از تاریخ" value={params.start || r.start} onChange={(start) => set({ start })} clearable={false} /></div><div><span className="mb-1 block text-xs text-muted">تا تاریخ</span><DateInput aria-label="تا تاریخ" value={params.end || r.end} onChange={(end) => set({ end })} clearable={false} /></div>
          {info?.filters.filter((f) => FILTERS[f]).map((f) => <div key={f}><span className="mb-1 block text-xs text-muted">{FILTERS[f].label}</span><RemoteSelect aria-label={FILTERS[f].label} source={FILTERS[f].source} value={params[f]} onChange={(v) => set({ [f]: v })} clearable placeholder="همه" /></div>)}
          {info?.filters.includes("customer_type") && <div><span className="mb-1 block text-xs text-muted">نوع مشتری</span><Select aria-label="نوع مشتری" value={params.customer_type} onChange={(e) => set({ customer_type: e.target.value })}><option value="">همه</option>{CUSTOMER_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>}
          <div className="flex flex-wrap gap-1 sm:col-span-full">{([["۷ روز", 6], ["۳۰ روز", 29], ["۹۰ روز", 89], ["یک سال", 364]] as const).map(([label, days]) => <Button key={label} variant="ghost" size="sm" onClick={() => set({ start: addDays(today, -days), end: today })}>{label}</Button>)}</div>
        </div>
        {r.summary.length > 0 && <StatGrid>{r.summary.map((s) => <Stat key={s.title} label={s.title} value={show(s.value, s.type, true)} />)}</StatGrid>}
        {r.chart && r.rows.length > 0 && <Card><Chart name={y?.title ?? ""} money={y?.type === "money"} kind={r.chart.type === "line" ? (r.rows.length > 12 ? "line" : "bar") : "rank"} labelTitle={r.columns.find((c) => c.key === r.chart!.x)?.title} data={r.rows.slice(0, r.chart.type === "line" ? 400 : 10).map((row) => ({ label: toFa(row[r.chart!.x] ?? "-"), value: Number(row[r.chart!.y] ?? 0) }))} /></Card>}
        <Card title={`جدول (${toFa(r.rows.length)} ردیف)`} action={r.columns.some((c) => c.type === "money") && <span className="text-xs text-muted">مبلغ‌ها به {unitLabel}</span>} flush>
          {r.rows.length === 0 ? <Empty title="در این بازه داده‌ای نیست">بازهٔ تاریخ یا فیلترها را تغییر دهید.</Empty> : <div className="max-h-[36rem] overflow-auto"><table className="nums w-full text-sm"><thead className="sticky top-0 bg-page text-xs text-muted"><tr>{r.columns.map((c) => <th key={c.key} scope="col" className={cn("px-4 py-2.5 font-medium whitespace-nowrap", numeric(c.type) ? "text-end" : "text-start")}>{c.title}</th>)}</tr></thead><tbody className="divide-y">{r.rows.slice(0, 500).map((row, i) => <tr key={i} className="hover:bg-page/60">{r.columns.map((c) => <td key={c.key} className={cn("px-4 py-2.5", numeric(c.type) ? "text-end whitespace-nowrap" : "min-w-28")}>{show(row[c.key], c.type)}</td>)}</tr>)}</tbody></table></div>}
          {r.rows.length > 500 && <p className="border-t px-5 py-3 text-xs text-muted">۵۰۰ ردیف نخست نشان داده شده است؛ خروجی اکسل همهٔ ردیف‌ها را دارد.</p>}
        </Card>
      </div>
    </>
  );
}
