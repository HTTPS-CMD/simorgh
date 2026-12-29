"use client";
import { useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormDialog } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { DateInput, Field, Input, MoneyInput, RemoteSelect } from "@/components/ui/controls";
import { Badge, Details, ErrorState, Ltr, PageHeader, PageSkeleton, Status, Tabs } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api, newKey } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDate, toFa } from "@/lib/format";
import { todayIso } from "@/lib/jalali";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { Crud } from "./crud";
import { ACTIVE, SOURCES } from "./sources";

type Journal = Omit<Schema["Journal"], "lines"> & { lines: Schema["Line"][] };
const dates = (n: string) => [{ name: `${n}__gte`, label: "از تاریخ", type: "date" as const }, { name: `${n}__lte`, label: "تا تاریخ", type: "date" as const }];
const cell = (v: string | null | undefined, money: (x: string, l: boolean) => string) => (Number(v) ? money(v!, false) : "-");

export function Ledger() {
  const { money } = useMoney();
  const [entry, setEntry] = useState<number | null>(null);
  const columns: Column<Schema["LedgerLine"]>[] = [{ key: "entry", header: "سند", primary: true, cell: (l) => <Ltr>{l.entry_number}</Ltr> }, { key: "date", header: "تاریخ", cell: (l) => formatDate(l.date) }, { key: "account", header: "حساب", cell: (l) => <>{toFa(l.account_code)}، {l.account_name}{(l.customer_name || l.bank_account_title) && <span className="block text-xs text-muted">{l.customer_name || l.bank_account_title}</span>}</> }, { key: "text", header: "شرح", cell: (l) => toFa(l.description || l.entry_description) }, { key: "debit", header: "بدهکار", end: true, cell: (l) => cell(l.debit, money) }, { key: "credit", header: "بستانکار", end: true, cell: (l) => cell(l.credit, money) }];
  return <><PageHeader title="دفتر حساب" description="ردیف‌های همهٔ اسناد قطعی." /><DataTable endpoint="admin/ledger/" columns={columns} onRow={(l) => setEntry(l.entry)} search="شماره سند، شرح یا مرجع" filters={[{ name: "account", label: "حساب", type: "remote", source: SOURCES.account }, { name: "customer", label: "مشتری", type: "remote", source: SOURCES.customer }, { name: "bank_account", label: "حساب بانکی", type: "remote", source: SOURCES.bankAccount }, ...dates("entry__date")]} />{entry && <JournalDetail id={entry} onClose={() => setEntry(null)} />}</>;
}
export function JournalPage() {
  const { can } = useSession();
  const { money } = useMoney();
  const [open, setOpen] = useState<number | "new" | null>(null);
  const columns: Column<Journal>[] = [{ key: "number", header: "شماره", primary: true, sort: "number", cell: (j) => <Ltr>{j.number}</Ltr> }, { key: "date", header: "تاریخ", sort: "date", cell: (j) => formatDate(j.date) }, { key: "text", header: "شرح", cell: (j) => toFa(j.description) }, { key: "ref", header: "مرجع", cell: (j) => <Ltr>{j.reference || "-"}</Ltr> }, { key: "status", header: "وضعیت", cell: (j) => (j.reversed_by_number ? <Badge tone="bad">برگشت‌خورده</Badge> : <Status value={j.status} label={j.status_display} />) }, { key: "total", header: "مبلغ", sort: "total", end: true, cell: (j) => money(j.total) }];
  return <><PageHeader title="اسناد حسابداری" description="سند قطعی ویرایش یا حذف نمی‌شود؛ اصلاح فقط با سند معکوس است.">{can("accounting.post") && <Button onClick={() => setOpen("new")}><Plus />سند دستی</Button>}</PageHeader><DataTable endpoint="admin/journal/" columns={columns} onRow={(j) => setOpen(j.id)} search="شماره، شرح یا مرجع" filters={dates("date")} />{open === "new" ? <ManualEntry onClose={() => setOpen(null)} /> : open && <JournalDetail id={open} onClose={() => setOpen(null)} />}</>;
}
function JournalDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { can } = useSession();
  const { money, unitLabel } = useMoney();
  const { data: j, error } = useQuery({ queryKey: ["journal", id], queryFn: () => api<Journal>(`admin/journal/${id}/`) });
  const reverse = useAction((reason: string) => api(`admin/journal/${id}/reverse/`, { method: "POST", body: { reason } }), { success: "سند معکوس صادر شد." });
  return (
    <Dialog open onOpenChange={onClose} size="xl" title={j ? `سند ${j.number}` : "سند"}>
      {error ? <ErrorState error={error} /> : !j ? <PageSkeleton /> : <>
        <Details className="lg:grid-cols-4" items={[["تاریخ", formatDate(j.date)], ["دوره", j.period_name], ["مرجع", <Ltr key="r">{j.reference || "-"}</Ltr>], ["ثبت‌کننده", j.created_by_name || "سیستم"], ["شرح", toFa(j.description)], ...(j.reversal_of_number ? [["معکوسِ سند", <Ltr key="o">{j.reversal_of_number}</Ltr>] as [string, React.ReactNode]] : []), ...(j.reversed_by_number ? [["برگشت با سند", <Ltr key="b">{j.reversed_by_number}</Ltr>] as [string, React.ReactNode]] : [])]} />
        <div className="mt-5 overflow-x-auto"><table className="nums w-full min-w-[34rem] text-sm"><thead className="bg-page text-xs text-muted"><tr><th className="px-3 py-2 text-start font-medium">حساب</th><th className="px-3 py-2 text-start font-medium">شرح</th><th className="px-3 py-2 text-end font-medium">بدهکار ({unitLabel})</th><th className="px-3 py-2 text-end font-medium">بستانکار ({unitLabel})</th></tr></thead><tbody>{j.lines.map((l) => <tr key={l.id} className="border-b"><td className="px-3 py-2">{toFa(l.account_code)}، {l.account_name}<span className="block text-xs text-muted">{l.customer_name || l.bank_account_title}</span></td><td className="px-3">{toFa(l.description ?? "")}</td><td className="px-3 text-end">{cell(l.debit, money)}</td><td className="px-3 text-end">{cell(l.credit, money)}</td></tr>)}</tbody><tfoot><tr className="font-bold text-title"><td colSpan={2} className="px-3 py-2">جمع</td><td className="px-3 text-end">{money(j.total, false)}</td><td className="px-3 text-end">{money(j.total, false)}</td></tr></tfoot></table></div>
        {can("accounting.post") && j.entry_type === "manual" && !j.reversed_by_number && !j.reversal_of_number && <div className="mt-5"><ConfirmButton variant="dangerOutline" title="صدور سند معکوس" reason="required" reasonLabel="دلیل" confirmLabel="صدور" danger onConfirm={(r) => reverse.mutateAsync(r)}>سند معکوس</ConfirmButton></div>}</>}
    </Dialog>
  );
}
type Line = { key: number; account: string; debit: string; credit: string; customer: string; bank_account: string; description: string };
function ManualEntry({ onClose }: { onClose: () => void }) {
  const { money } = useMoney();
  const blank = (key: number): Line => ({ key, account: "", debit: "", credit: "", customer: "", bank_account: "", description: "" });
  const [idem] = useState(newKey);
  const [date, setDate] = useState(todayIso());
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState([blank(1), blank(2)]);
  const set = (key: number, change: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const sum = (k: "debit" | "credit") => lines.reduce((s, l) => s + BigInt(l[k] || 0), BigInt(0));
  const balanced = sum("debit") === sum("credit") && sum("debit") > BigInt(0);
  const save = useAction(() => api("admin/journal/", { method: "POST", idempotencyKey: idem, body: { date, description, reference, lines: lines.map((l) => ({ account: l.account, debit: l.debit || "0", credit: l.credit || "0", description: l.description, customer: l.account === "1103" && l.customer ? Number(l.customer) : null, bank_account: l.account === "1102" && l.bank_account ? Number(l.bank_account) : null })) } }), { success: "سند ثبت شد.", onDone: onClose });
  return (
    <Dialog open onOpenChange={onClose} size="xl" title="سند دستی">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr_12rem]"><Field label="تاریخ" required>{(p) => <DateInput {...p} value={date} onChange={setDate} clearable={false} />}</Field><Field label="شرح سند" required>{(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field><Field label="مرجع">{(p) => <Input {...p} value={reference} onChange={(e) => setReference(e.target.value)} />}</Field></div>
        <ul className="mt-5 grid gap-3">{lines.map((l, i) => <li key={l.key} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]"><RemoteSelect aria-label={`حساب ردیف ${toFa(i + 1)}`} source={SOURCES.accountCode} value={l.account} onChange={(account) => set(l.key, { account })} placeholder="حساب" /><MoneyInput aria-label={`بدهکار ردیف ${toFa(i + 1)}`} placeholder="بدهکار" value={l.debit} onChange={(debit) => set(l.key, { debit, credit: "" })} /><MoneyInput aria-label={`بستانکار ردیف ${toFa(i + 1)}`} placeholder="بستانکار" value={l.credit} onChange={(credit) => set(l.key, { credit, debit: "" })} /><Button variant="ghost" size="icon" aria-label="حذف ردیف" disabled={lines.length < 3} onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Trash2 /></Button>
          {l.account === "1103" && <RemoteSelect aria-label="مشتری" placeholder="مشتری" source={SOURCES.customer} value={l.customer} onChange={(customer) => set(l.key, { customer })} />}{l.account === "1102" && <RemoteSelect aria-label="حساب بانکی" placeholder="حساب بانکی" source={SOURCES.bankAccount} value={l.bank_account} onChange={(bank_account) => set(l.key, { bank_account })} />}<Input aria-label="شرح ردیف" placeholder="شرح ردیف" value={l.description} onChange={(e) => set(l.key, { description: e.target.value })} className="sm:col-span-2" /></li>)}</ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><Button variant="outline" size="sm" onClick={() => setLines([...lines, blank(Math.max(...lines.map((l) => l.key)) + 1)])}><Plus />ردیف تازه</Button><p className={`nums text-sm ${balanced ? "text-ok" : "text-bad"}`}>بدهکار {money(String(sum("debit")))}، بستانکار {money(String(sum("credit")))}{balanced ? "، تراز است" : "، تراز نیست"}</p></div>
        <div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>انصراف</Button><Button type="submit" loading={save.isPending} disabled={!balanced || !description.trim() || lines.some((l) => !l.account)}>ثبت قطعی</Button></div>
      </form>
    </Dialog>
  );
}

const TYPES = [["asset", "دارایی"], ["liability", "بدهی"], ["equity", "سرمایه"], ["income", "درآمد"], ["expense", "هزینه"]] as const;
export function ChartPage() {
  const { can } = useSession();
  const { money } = useMoney();
  const [tab, setTab] = useState<"chart" | "periods">("chart");
  const [adding, setAdding] = useState(false);
  const act = useAction(({ id, path }: { id: number; path: string }) => api(`admin/periods/${id}/${path}/`, { method: "POST" }), { success: "انجام شد." });
  return (
    <>
      <PageHeader title="سرفصل‌ها و دوره‌های مالی">{tab === "periods" && can("accounting.close") && <Button onClick={() => setAdding(true)}><Plus />دورهٔ جدید</Button>}</PageHeader>
      <Tabs value={tab} onChange={setTab} items={[{ value: "chart", label: "سرفصل حساب‌ها" }, { value: "periods", label: "دوره‌های مالی" }]} />
      {tab === "chart" ? <Crud<Schema["ChartAccount"]> embedded id="c" title="سرفصل‌ها" noun="سرفصل" endpoint="admin/chart-of-accounts/" need="accounting.post" name={(a) => a.name} canDelete={(a) => !a.is_system} initial={{ is_active: true }} filters={[{ name: "account_type", label: "نوع", type: "select", options: TYPES }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]}
        columns={[{ key: "name", header: "حساب", primary: true, cell: (a) => a.name }, { key: "code", header: "کد", cell: (a) => toFa(a.code) }, { key: "type", header: "نوع", cell: (a) => a.account_type_display }, { key: "debit", header: "گردش بدهکار", end: true, cell: (a) => money(a.debit, false) }, { key: "credit", header: "گردش بستانکار", end: true, cell: (a) => money(a.credit, false) }, { key: "active", header: "وضعیت", cell: (a) => (a.is_active ? "فعال" : "غیرفعال") }]}
        fields={(row) => row?.is_system ? [{ name: "name", label: "نام حساب", required: true, hint: "کد و نوع حساب‌های پایه ثابت است." }] : [{ name: "code", label: "کد", required: true, ltr: true }, { name: "name", label: "نام حساب", required: true }, { name: "account_type", label: "نوع", type: "select", required: true, options: TYPES }, { name: "is_active", label: "فعال", type: "checkbox" }]} />
        : <DataTable<Schema["Period"]> endpoint="admin/periods/" search={false} exportable={false} columns={[{ key: "name", header: "دوره", primary: true, cell: (p) => toFa(p.name) }, { key: "start", header: "آغاز", cell: (p) => formatDate(p.start_date) }, { key: "end", header: "پایان", cell: (p) => formatDate(p.end_date) }, { key: "closed", header: "وضعیت", cell: (p) => (p.is_closed ? <Badge>بسته</Badge> : <Badge tone="ok">باز</Badge>) }, { key: "by", header: "بسته‌شده توسط", cell: (p) => p.closed_by_name || "-" }]}
          actions={can("accounting.close") ? (p) => p.is_closed ? <ConfirmButton size="sm" variant="outline" title="بازگشایی دوره" description="ثبت سند در این دوره دوباره ممکن می‌شود." confirmLabel="بازگشایی" onConfirm={() => act.mutateAsync({ id: p.id, path: "reopen" })}>بازگشایی</ConfirmButton> : <ConfirmButton size="sm" variant="outline" title="بستن دوره" description="پس از بستن، هیچ سندی با تاریخ این دوره ثبت نمی‌شود." confirmLabel="بستن دوره" onConfirm={() => act.mutateAsync({ id: p.id, path: "close" })}>بستن</ConfirmButton> : undefined} />}
      {adding && <FormDialog open onClose={() => setAdding(false)} title="دورهٔ مالی جدید" path="admin/periods/" fields={[{ name: "name", label: "نام دوره", required: true }, { name: "start_date", label: "تاریخ آغاز", type: "date", required: true }, { name: "end_date", label: "تاریخ پایان", type: "date", required: true }]} />}
    </>
  );
}
