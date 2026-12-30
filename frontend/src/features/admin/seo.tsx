"use client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleMinus, ExternalLink, Pencil, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FormDialog, ImageInput } from "@/components/auto-form";
import { DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/controls";
import { Badge, Card, ErrorState, PageHeader, PageSkeleton, Skeleton, Stat, StatGrid, Tabs } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api, ApiError } from "@/lib/api/client";
import type { Page, Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { Crud } from "./crud";
import { ACTIVE } from "./sources";
import { SettingsForm } from "./system";

type Kind = "page" | "product" | "category" | "brand" | "manufacturer" | "vehicle";
type Target = { kind: Kind; key: string };
type Row = Target & { id: string; name: string; path: string; title: string; description: string; own_title: string; own_description: string; keyword: string; index: boolean; cornerstone: boolean; score: number };
type Meta = { title: string; description: string; keyword: string; canonical: string; noindex: boolean; nofollow: boolean; in_sitemap: boolean; cornerstone: boolean; og_title: string; og_description: string; og_image: string | null };
type Detail = Target & { name: string; path: string; slug: string | null; meta: Meta; score: number; checks: { group: string; state: "good" | "ok" | "bad"; text: string }[]; preview: { title: string; description: string; image: string | null; og_title: string; og_description: string; index: boolean } };
type Overview = { score: number; kinds: { kind: Kind; count: number; indexed: number; with_keyword: number; score: number }[]; weak: (Target & { name: string; path: string; score: number })[]; checks: { ok: boolean; text: string; tab: string }[]; redirects: number; missing: number };

const KIND: Record<Kind, string> = { page: "صفحه‌ها", product: "قطعه‌ها", category: "دسته‌ها", brand: "برندها", manufacturer: "خودروسازها", vehicle: "خودروها" };
const KINDS = Object.entries(KIND) as [Kind, string][];
const STATE = [["no_keyword", "بدون کلیدواژه"], ["noindex", "پنهان از گوگل"], ["cornerstone", "محتوای کلیدی"]] as const;
const tone = (score: number) => (score >= 80 ? "ok" : score >= 50 ? "wait" : "bad");
const Score = ({ value }: { value: number }) => <Badge tone={tone(value)}>{toFa(value)} از ۱۰۰</Badge>;
const readable = (path: string) => { try { return decodeURIComponent(path); } catch { return path; } };

function Ring({ value, size = "size-28" }: { value: number; size?: string }) {
  const color = { ok: "text-ok", wait: "text-wait", bad: "text-bad" }[tone(value)];
  return (
    <div className={cn("relative grid shrink-0 place-items-center", size, color)} role="img" aria-label={`امتیاز ${toFa(value)} از ۱۰۰`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="50" cy="50" r="43" fill="none" stroke="var(--color-line)" strokeWidth="9" /><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray={`${value} 100`} className="transition-[stroke-dasharray] duration-500" /></svg>
      <span className="text-3xl font-black" aria-hidden>{toFa(value)}</span>
    </div>
  );
}

export function SeoPage() {
  const [tab, setTab] = useState("overview"), [group, setGroup] = useState("seo_titles"), [editing, setEditing] = useState<Target | null>(null);
  const settings = (key: string) => { setGroup(key); setTab("settings"); };
  return (
    <>
      <PageHeader title="سئو" description="عنوان، توضیح، ایندکس، نقشهٔ سایت و تغییر مسیر همهٔ صفحه‌های عمومی."><Button asChild variant="outline"><a href="/sitemap.xml" target="_blank" rel="noopener"><ExternalLink />نقشهٔ سایت</a></Button><Button asChild variant="outline"><a href="/robots.txt" target="_blank" rel="noopener"><ExternalLink />robots.txt</a></Button></PageHeader>
      <Tabs value={tab} onChange={setTab} items={[{ value: "overview", label: "داشبورد" }, { value: "items", label: "صفحه‌ها و محتوا" }, { value: "bulk", label: "ویرایش گروهی" }, { value: "redirects", label: "تغییر مسیر" }, { value: "missing", label: "خطاهای ۴۰۴" }, { value: "settings", label: "تنظیمات سئو" }]} />
      {tab === "overview" ? <OverviewTab onEdit={setEditing} onTab={setTab} onSettings={settings} />
        : tab === "items" ? <Items onEdit={setEditing} />
          : tab === "bulk" ? <Bulk />
            : tab === "redirects" ? <Redirects />
              : tab === "missing" ? <Missing />
                : <SettingsForm key={group} endpoint="admin/seo/settings/" first={group}><IndexNow /></SettingsForm>}
      {editing && <Editor key={`${editing.kind}-${editing.key}`} target={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function OverviewTab({ onEdit, onTab, onSettings }: { onEdit: (t: Target) => void; onTab: (tab: string) => void; onSettings: (group: string) => void }) {
  const { data, error, refetch } = useQuery({ queryKey: ["seo"], queryFn: () => api<Overview>("admin/seo/") });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  const total = data.kinds.reduce((n, k) => n + k.count, 0), indexed = data.kinds.reduce((n, k) => n + k.indexed, 0);
  return (
    <div className="grid gap-6">
      <StatGrid><Stat label="صفحهٔ عمومی" value={formatNumber(total)} /><Stat label="قابل ایندکس" value={formatNumber(indexed)} /><Stat label="تغییر مسیر فعال" value={formatNumber(data.redirects)} /><Stat label="نشانی پیدانشده" value={formatNumber(data.missing)} tone={data.missing ? "wait" : undefined} /></StatGrid>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="سلامت سئوی سایت">
          <div className="flex flex-wrap items-center gap-6"><Ring value={data.score} /><ul className="grid min-w-60 flex-1 gap-2.5 text-sm">{data.checks.map((c) => (
            <li key={c.text} className="flex items-start gap-2.5">{c.ok ? <CircleCheck className="mt-1 size-4.5 shrink-0 text-ok" aria-label="خوب" /> : <CircleAlert className="mt-1 size-4.5 shrink-0 text-bad" aria-label="نیاز به اقدام" />}<span className="flex-1">{c.text}</span>{!c.ok && c.tab.startsWith("seo_") && <button type="button" onClick={() => onSettings(c.tab)} className="-my-1.5 min-h-9 shrink-0 font-bold text-title underline underline-offset-4">درست کردن</button>}</li>
          ))}</ul></div>
        </Card>
        <Card title="امتیاز هر بخش"><ul className="grid gap-4">{data.kinds.map((k) => (
          <li key={k.kind}><div className="flex justify-between gap-3 text-sm"><span className="font-bold text-title">{KIND[k.kind]}</span><span className="text-muted">{toFa(k.with_keyword)} از {toFa(k.count)} کلیدواژه دارد، امتیاز {toFa(k.score)}</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-page"><div className="h-full rounded-full bg-navy" style={{ width: `${k.score}%` }} /></div></li>
        ))}</ul></Card>
      </div>
      <Card title="از این‌ها شروع کنید" action={<Button variant="ghost" size="sm" onClick={() => onTab("items")}>همهٔ صفحه‌ها</Button>}><ul className="divide-y">{data.weak.map((w) => <li key={`${w.kind}-${w.key}`} className="flex items-center gap-4 py-2.5"><span className="min-w-0 flex-1"><span className="block font-medium text-title">{w.name}</span><bdi dir="ltr" className="block text-end truncate text-xs text-muted">{readable(w.path)}</bdi></span><Score value={w.score} /><Button variant="outline" size="sm" onClick={() => onEdit(w)}><Pencil />ویرایش</Button></li>)}</ul></Card>
    </div>
  );
}

function KindSelect({ value, onChange }: { value: Kind; onChange: (k: Kind) => void }) {
  return <div role="group" aria-label="نوع محتوا" className="mb-4 flex flex-wrap gap-2">{KINDS.map(([k, label]) => <Button key={k} size="sm" className="h-10 px-4" variant={k === value ? "navy" : "outline"} aria-pressed={k === value} onClick={() => onChange(k)}>{label}</Button>)}</div>;
}
function Items({ onEdit }: { onEdit: (t: Target) => void }) {
  const [kind, setKind] = useState<Kind>("page");
  return (
    <>
      <KindSelect value={kind} onChange={setKind} />
      <DataTable<Row> key={kind} endpoint="admin/seo/items/" id="s" params={{ kind }} exportable={false} search="نام یا نشانی" onRow={onEdit} empty="صفحه‌ای پیدا نشد" filters={[{ name: "state", label: "نمایش", type: "select", options: STATE }]}
        columns={[
          { key: "name", header: "صفحه", primary: true, cell: (r) => <>{r.name}<bdi dir="ltr" className="block text-end max-w-64 truncate text-xs font-normal text-muted">{readable(r.path)}</bdi></> },
          { key: "title", header: "آنچه گوگل نشان می‌دهد", cell: (r) => <span className="block max-w-md"><span className="block font-medium">{r.title}</span><span className="line-clamp-2 text-xs text-muted">{r.description}</span></span> },
          { key: "keyword", header: "کلیدواژه", cell: (r) => r.keyword || "-" }, { key: "index", header: "ایندکس", cell: (r) => <Badge tone={r.index ? "ok" : "off"}>{r.index ? "باز" : "پنهان"}</Badge> }, { key: "score", header: "امتیاز", cell: (r) => <Score value={r.score} /> },
        ]} actions={(r) => <Button variant="ghost" size="iconSm" aria-label={`ویرایش سئوی ${r.name}`} onClick={() => onEdit(r)}><Pencil /></Button>} />
    </>
  );
}

/** Titles, descriptions and keywords of many pages at once. */
function Bulk() {
  const client = useQueryClient();
  const [kind, setKind] = useState<Kind>("product"), [page, setPage] = useState(1), [draft, setDraft] = useState<Record<string, Partial<Pick<Meta, "title" | "description" | "keyword">>>>({}), [busy, setBusy] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ["seo-bulk", kind, page], queryFn: () => api<Page<Row>>("admin/seo/items/", { params: { kind, page, page_size: 20 } }), placeholderData: keepPreviousData });
  const changed = Object.keys(draft).length, pages = Math.ceil((data?.count ?? 0) / 20);
  const save = async () => {
    setBusy(true);
    let failed = "";
    const left = { ...draft };
    for (const [key, body] of Object.entries(draft)) {
      try { await api("admin/seo/item/", { method: "PUT", params: { kind, key }, body }); delete left[key]; } catch (e) { failed = (e as Error).message; }
    }
    setDraft(left);
    setBusy(false);
    if (failed) toast.error(failed); else toast.success(`${toFa(changed)} صفحه ذخیره شد.`);
    await client.invalidateQueries();
  };
  const move = (run: () => void) => { if (changed) toast.error("اول تغییرها را ذخیره کنید یا کنار بگذارید."); else run(); };
  if (error) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <KindSelect value={kind} onChange={(k) => move(() => { setKind(k); setPage(1); })} />
      <p className="mb-4 text-sm text-muted">خانهٔ خالی از الگوی تنظیمات پر می‌شود؛ متن کم‌رنگ همان نتیجهٔ الگوست.</p>
      <div className="grid gap-3">{!data ? <Skeleton className="h-96" /> : data.results.map((r) => {
        const own = { title: r.own_title, description: r.own_description, keyword: r.keyword }, now = { ...own, ...draft[r.key] };
        const set = (name: keyof typeof own, value: string) => setDraft((d) => { const next = { ...d[r.key], [name]: value }; if (value === own[name]) delete next[name]; const all = { ...d, [r.key]: next }; if (!Object.keys(next).length) delete all[r.key]; return all; });
        return (
          <div key={r.key} className={cn("surface grid items-start gap-3 p-4 lg:grid-cols-[13rem_1.3fr_2fr_1fr]", draft[r.key] && "outline-2 outline-orange")}>
            <div><p className="font-bold text-title">{r.name}</p><div className="mt-1"><Score value={r.score} /></div></div>
            <Input aria-label={`عنوان ${r.name}`} maxLength={200} value={now.title} placeholder={r.title} onChange={(e) => set("title", e.target.value)} />
            <Textarea aria-label={`توضیح ${r.name}`} rows={2} maxLength={400} value={now.description} placeholder={r.description} onChange={(e) => set("description", e.target.value)} />
            <Input aria-label={`کلیدواژهٔ ${r.name}`} maxLength={100} value={now.keyword} placeholder="کلیدواژه" onChange={(e) => set("keyword", e.target.value)} />
          </div>
        );
      })}</div>
      <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-card p-3 shadow-lift">
        <Button loading={busy} disabled={!changed} onClick={save}>ذخیرهٔ {changed ? `${toFa(changed)} صفحه` : "تغییرها"}</Button>{changed > 0 && <Button variant="ghost" onClick={() => setDraft({})}>کنار گذاشتن</Button>}
        {pages > 1 && <span className="ms-auto flex items-center gap-2 text-sm"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => move(() => setPage(page - 1))}>قبلی</Button>{toFa(page)} از {toFa(pages)}<Button variant="outline" size="sm" disabled={page >= pages} onClick={() => move(() => setPage(page + 1))}>بعدی</Button></span>}
      </div>
    </>
  );
}

const CODES = [["301", "۳۰۱، انتقال دائمی"], ["302", "۳۰۲، انتقال موقت"], ["307", "۳۰۷، موقت با حفظ روش"], ["410", "۴۱۰، محتوا حذف شده"]] as const;
const MATCH = [["exact", "همین نشانی"], ["prefix", "این نشانی و زیرشاخه‌هایش"]] as const;
const REDIRECT_FIELDS = [
  { name: "source", label: "نشانی قدیمی", required: true, ltr: true, hint: "مثل ⁦/old-page⁩" }, { name: "target", label: "نشانی تازه", ltr: true, required: true, hint: "مثل ⁦/catalog⁩ یا یک نشانی کامل با ⁦https://⁩", showIf: (v: Record<string, unknown>) => v.code !== "410" },
  { name: "code", label: "نوع", type: "select" as const, required: true, options: CODES }, { name: "match", label: "شامل", type: "select" as const, required: true, options: MATCH }, { name: "is_active", label: "فعال", type: "checkbox" as const },
];
const withCode = (b: Record<string, unknown>) => ({ ...b, code: Number(b.code) });
function Redirects() {
  return (
    <Crud<Schema["Redirect"]> embedded id="r" title="تغییر مسیر" noun="تغییر مسیر" endpoint="admin/seo/redirects/" need="seo.manage" name={(r) => r.source} search="نشانی" transform={withCode} initial={{ code: "301", match: "exact", is_active: true }}
      filters={[{ name: "code", label: "نوع", type: "select", options: CODES }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]} fields={REDIRECT_FIELDS}
      columns={[{ key: "source", header: "از", primary: true, cell: (r) => <bdi dir="ltr">{r.source}{r.match === "prefix" && "/*"}</bdi> }, { key: "target", header: "به", cell: (r) => <bdi dir="ltr">{r.target || "حذف شده"}</bdi> }, { key: "code", header: "کد", cell: (r) => toFa(r.code ?? 301) }, { key: "hits", header: "استفاده", sort: "hits", cell: (r) => formatNumber(r.hits) }, { key: "last", header: "آخرین بار", cell: (r) => formatDateTime(r.last_hit_at) }, { key: "active", header: "وضعیت", cell: (r) => <Badge tone={r.is_active ? "ok" : "off"}>{r.is_active ? "فعال" : "غیرفعال"}</Badge> }]} />
  );
}
function Missing() {
  const [fixing, setFixing] = useState<Schema["MissingPage"] | null>(null);
  const remove = useAction((id: number) => api(`admin/seo/missing/${id}/`, { method: "DELETE" }), { success: "از فهرست حذف شد." });
  return (
    <>
      <DataTable<Schema["MissingPage"]> endpoint="admin/seo/missing/" id="m" search="نشانی" empty="نشانی پیدانشده‌ای ثبت نشده است" columns={[{ key: "path", header: "نشانی", primary: true, cell: (m) => <bdi dir="ltr">{m.path}</bdi> }, { key: "hits", header: "بازدید", sort: "hits", cell: (m) => formatNumber(m.hits) }, { key: "ref", header: "از صفحهٔ", cell: (m) => <bdi dir="ltr" className="block text-end max-w-72 truncate">{m.referrer || "-"}</bdi> }, { key: "seen", header: "آخرین بار", sort: "last_seen", cell: (m) => formatDateTime(m.last_seen) }]}
        actions={(m) => <><Button variant="outline" size="sm" onClick={() => setFixing(m)}>تغییر مسیر</Button><ConfirmButton variant="ghost" size="sm" title="حذف از فهرست" description={`«${m.path}» از گزارش حذف می‌شود.`} confirmLabel="حذف" danger onConfirm={() => remove.mutateAsync(m.id)}>حذف</ConfirmButton></>} />
      {fixing && <FixDialog missing={fixing} onClose={() => setFixing(null)} />}
    </>
  );
}
function FixDialog({ missing, onClose }: { missing: Schema["MissingPage"]; onClose: () => void }) {
  return <FormDialog open onClose={onClose} title="تغییر مسیر نشانی پیدانشده" path="admin/seo/redirects/" fields={REDIRECT_FIELDS} initial={{ source: missing.path, code: "301", match: "exact", is_active: true }} transform={withCode} success="تغییر مسیر ساخته شد." />;
}
function IndexNow() {
  const send = useAction(() => api<{ count: number }>("admin/seo/indexnow/", { method: "POST" }), { onDone: (r) => toast.success(`${toFa(r.count)} نشانی اعلام شد.`) });
  return <Card title="اعلام فوری به موتورهای جستجو" className="mt-6"><div className="flex flex-wrap items-center justify-between gap-4"><p className="max-w-2xl text-sm leading-7 text-muted">همهٔ نشانی‌های نقشهٔ سایت با IndexNow به Bing و Yandex فرستاده می‌شود. گوگل از این روش پشتیبانی نمی‌کند و نقشهٔ سایت را از Search Console می‌خواند.</p><Button variant="navy" loading={send.isPending} onClick={() => send.mutate()}><Send />ارسال نشانی‌ها</Button></div></Card>;
}

const VARIABLES: [string, string][] = [["%title%", "نام"], ["%sep%", "جداکننده"], ["%sitename%", "نام سایت"], ["%sku%", "کد قطعه"], ["%brand%", "برند"], ["%category%", "دسته"], ["%maker%", "خودروساز"]];
const ICON = { good: [CircleCheck, "text-ok", "خوب"], ok: [CircleMinus, "text-wait", "قابل بهتر شدن"], bad: [CircleAlert, "text-bad", "نیاز به اقدام"] } as const;
const GROUP: Record<string, string> = { keyword: "کلیدواژه", title: "عنوان", description: "توضیح", content: "محتوا", social: "اشتراک‌گذاری", index: "ایندکس" };

const Counter = ({ text, low, high }: { text: string; low: number; high: number }) => <span className={cn("text-xs", text.length < low || text.length > high ? "text-wait" : "text-ok")}>{toFa(text.length)} نویسه، بهتر است {toFa(low)} تا {toFa(high)} باشد</span>;
const Tokens = ({ onPick }: { onPick: (variable: string) => void }) => <div className="mt-2 flex flex-wrap gap-1.5">{VARIABLES.map(([v, label]) => <button key={v} type="button" onClick={() => onPick(v)} className="min-h-7 rounded-full bg-page px-2.5 text-xs text-title transition-colors hover:bg-orange-soft">{label}</button>)}</div>;

function Editor({ target, onClose }: { target: Target; onClose: () => void }) {
  const client = useQueryClient(), params = { kind: target.kind, key: target.key };
  const { data: stored, error } = useQuery({ queryKey: ["seo-item", target.kind, target.key], queryFn: () => api<Detail>("admin/seo/item/", { params }), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
  const [draft, setDraft] = useState<Partial<Meta & { slug: string }>>({}), [live, setLive] = useState(draft), [tab, setTab] = useState<"main" | "social" | "advanced">("main"), [busy, setBusy] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { const t = setTimeout(() => setLive(draft), 350); return () => clearTimeout(t); }, [draft]);
  // The server scores the draft, so the panel and the site can never disagree.
  const scored = useQuery({ queryKey: ["seo-draft", target.kind, target.key, live], enabled: Object.keys(live).length > 0, queryFn: ({ signal }) => api<Detail>("admin/seo/item/", { method: "POST", params, body: live, signal }), placeholderData: keepPreviousData, retry: false, gcTime: 0 });
  const view = (Object.keys(draft).length && scored.data) || stored;
  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      await api("admin/seo/item/", { method: "PUT", params, body: draft });
      toast.success("سئوی صفحه ذخیره شد.");
      onClose();
      await client.invalidateQueries();
    } catch (e) {
      const fields = (e as ApiError).fields ?? {};
      setErrors(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v)])));
      if ("canonical" in fields || "slug" in fields) setTab("advanced");
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };
  if (error) return <Dialog open onOpenChange={onClose} title="سئوی صفحه"><ErrorState error={error} /></Dialog>;
  if (!stored || !view) return <Dialog open onOpenChange={onClose} title="سئوی صفحه" size="xl"><Skeleton className="h-96" /></Dialog>;
  const now = { ...stored.meta, slug: stored.slug ?? "", ...draft }, set = (change: typeof draft) => setDraft((d) => ({ ...d, ...change })), seen = view.preview;
  const insert = (name: "title" | "description", v: string) => set({ [name]: `${now[name]}${now[name] && !now[name].endsWith(" ") ? " " : ""}${v}` });
  return (
    <Dialog open onOpenChange={onClose} title={`سئوی ${stored.name}`} size="xl" footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>انصراف</Button><Button loading={busy} disabled={!Object.keys(draft).length} onClick={save}>ذخیره</Button></div>}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Tabs value={tab} onChange={setTab} items={[{ value: "main", label: "عمومی" }, { value: "social", label: "شبکه‌های اجتماعی" }, { value: "advanced", label: "پیشرفته" }]} />
          {tab === "main" ? (
            <div className="grid gap-4">
              <div className="rounded-xl border bg-card p-4" aria-label="پیش‌نمایش گوگل" role="group"><p className="truncate text-xs text-muted" dir="ltr"><bdi>{typeof window === "undefined" ? "" : window.location.host}{readable(stored.path)}</bdi></p><p className="mt-1 line-clamp-2 text-lg leading-7 text-[#1a0dab]">{seen.title}</p><p className="mt-1 line-clamp-3 text-sm leading-6 text-ink">{seen.description}</p></div>
              <Field label="کلیدواژهٔ اصلی" hint="عبارتی که دوست دارید این صفحه با آن پیدا شود." error={errors.keyword}>{(p) => <Input {...p} maxLength={100} value={now.keyword} onChange={(e) => set({ keyword: e.target.value })} />}</Field>
              <div><Field label="عنوان سئو" error={errors.title}>{(p) => <Input {...p} maxLength={200} value={now.title} placeholder={seen.title} onChange={(e) => set({ title: e.target.value })} />}</Field><Counter text={seen.title} low={30} high={60} /><Tokens onPick={(v) => insert("title", v)} /></div>
              <div><Field label="توضیح متا" error={errors.description}>{(p) => <Textarea {...p} rows={3} maxLength={400} value={now.description} placeholder={seen.description} onChange={(e) => set({ description: e.target.value })} />}</Field><Counter text={seen.description} low={80} high={160} /><Tokens onPick={(v) => insert("description", v)} /></div>
              <Checkbox label="این صفحه محتوای کلیدی سایت است" checked={now.cornerstone} onChange={(e) => set({ cornerstone: e.target.checked })} />
            </div>
          ) : tab === "social" ? (
            <div className="grid gap-4">
              <div className="overflow-hidden rounded-xl border bg-card" role="group" aria-label="پیش‌نمایش شبکه‌های اجتماعی">{seen.image ? <img src={seen.image} alt="" className="aspect-[1.91/1] w-full object-cover" /> : <div className="grid aspect-[1.91/1] place-items-center bg-page text-sm text-muted">تصویری انتخاب نشده است</div>}<div className="p-4"><p className="font-bold text-title">{seen.og_title}</p><p className="mt-1 line-clamp-2 text-sm text-muted">{seen.og_description}</p></div></div>
              <Field label="تصویر اشتراک‌گذاری" hint="۱۲۰۰ در ۶۳۰ پیکسل.">{(p) => <ImageInput {...p} value={now.og_image} onChange={(og_image) => set({ og_image })} />}</Field>
              <Field label="عنوان اشتراک‌گذاری">{(p) => <Input {...p} maxLength={200} value={now.og_title} placeholder={seen.title} onChange={(e) => set({ og_title: e.target.value })} />}</Field>
              <Field label="توضیح اشتراک‌گذاری">{(p) => <Textarea {...p} rows={3} maxLength={400} value={now.og_description} placeholder={seen.description} onChange={(e) => set({ og_description: e.target.value })} />}</Field>
            </div>
          ) : (
            <div className="grid gap-4">
              <Checkbox label="از نتایج جستجو پنهان باشد (noindex)" checked={now.noindex} onChange={(e) => set({ noindex: e.target.checked })} />
              <Checkbox label="پیوندهای صفحه دنبال نشوند (nofollow)" checked={now.nofollow} onChange={(e) => set({ nofollow: e.target.checked })} />
              <Checkbox label="در نقشهٔ سایت باشد" checked={now.in_sitemap} onChange={(e) => set({ in_sitemap: e.target.checked })} />
              <Field label="نشانی کانونی (Canonical)" hint="خالی یعنی همین صفحه." error={errors.canonical}>{(p) => <Input {...p} dir="ltr" value={now.canonical} placeholder={stored.path} onChange={(e) => set({ canonical: e.target.value })} />}</Field>
              {stored.slug !== null && <Field label="نامک در نشانی" hint="نشانی قبلی خودکار به نشانی تازه منتقل می‌شود." error={errors.slug}>{(p) => <Input {...p} value={now.slug} onChange={(e) => set({ slug: e.target.value })} />}</Field>}
            </div>
          )}
        </div>
        <aside aria-label="تحلیل صفحه" className="h-fit rounded-2xl bg-page p-5">
          <div className="flex items-center gap-4"><Ring value={view.score} size="size-22" /><p className="text-sm leading-6 text-muted">{view.score >= 80 ? "وضعیت این صفحه خوب است." : view.score >= 50 ? "چند اصلاح کوچک مانده است." : "این صفحه به کار نیاز دارد."}</p></div>
          <div className="mt-4 grid gap-4" aria-live="polite">{Object.entries(GROUP).filter(([g]) => view.checks.some((c) => c.group === g)).map(([g, label]) => <div key={g}><h3 className="text-sm">{label}</h3><ul className="mt-1.5 grid gap-1.5 text-sm">{view.checks.filter((c) => c.group === g).map((c) => { const [Icon, color, word] = ICON[c.state]; return <li key={c.text} className="flex gap-2 leading-6"><Icon className={cn("mt-1 size-4 shrink-0", color)} aria-label={word} />{c.text}</li>; })}</ul></div>)}</div>
        </aside>
      </div>
    </Dialog>
  );
}
