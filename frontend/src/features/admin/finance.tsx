"use client";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable, type Filter } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, Details, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status, Tabs } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api, newKey } from "@/lib/api/client";
import type { FinanceSummary, Schema } from "@/lib/api/types";
import { formatDate, formatDateTime, toFa } from "@/lib/format";
import { todayIso } from "@/lib/jalali";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { CHECK_STATUS } from "../portal/finance";
import { PAYMENT_STATE } from "../portal/payments";
import { Crud } from "./crud";
import { ChecksSoon } from "./dashboard";
import { useStaffDashboard } from "./nav";
import { CUSTOMER_TYPES, SOURCES } from "./sources";

const period = (name: string): Filter[] => [{ name: `${name}__gte`, label: "از تاریخ", type: "date" }, { name: `${name}__lte`, label: "تا تاریخ", type: "date" }];
const customerFilter: Filter = { name: "customer", label: "مشتری", type: "remote", source: SOURCES.customer };
const METHODS = [["bank", "واریز بانکی"], ["card", "کارت به کارت"], ["cash", "نقدی"]] as const;
const needsBank = (v: Record<string, unknown>) => v.method === "bank" || v.method === "card";

export function FinanceDashboard() {
  const { data, error, refetch } = useStaffDashboard();
  const { money } = useMoney();
  const { can } = useSession();
  const f = data?.finance;
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!f) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="داشبورد مالی">{can("payments.create") && <Button asChild><Link href="/admin/finance/payments?new=1">ثبت دریافت</Link></Button>}</PageHeader>
      <div className="grid gap-4">
        <StatGrid><Stat label="طلب از مشتریان" value={money(f.receivable)} href="/admin/finance/accounts" /><Stat label="دریافتی سی روز اخیر" value={money(f.received)} href="/admin/finance/payments" /><Stat label="پرداختی سی روز اخیر" value={money(f.paid_out)} href="/admin/finance/disbursements" /><Stat label="موجودی حساب‌های بانکی" value={f.bank_total === undefined ? "-" : money(f.bank_total)} href="/admin/finance/bank" /></StatGrid>
        <StatGrid><Stat label="دریافت در انتظار تأیید" value={toFa(f.pending_payments)} note={money(f.pending_amount)} href="/admin/finance/payments?status=pending" tone={f.pending_payments ? "wait" : undefined} /><Stat label="درخواست اعتبار باز" value={toFa(f.credit_requests)} href="/admin/finance/credits?status=pending" tone={f.credit_requests ? "wait" : undefined} /><Stat label="چک‌های وصول‌نشده" value={money(f.checks_outstanding)} href="/admin/finance/checks" /><Stat label="چک سررسید گذشته" value={toFa(f.checks_overdue)} href="/admin/finance/checks" tone={f.checks_overdue ? "bad" : undefined} /></StatGrid>
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start"><Card title="چک‌های نزدیک به سررسید" flush><ChecksSoon checks={f.checks_soon} /></Card>
          <Card title="گزارش‌های پرکاربرد" flush><ul className="divide-y text-sm">{[["customer-balances", "ماندهٔ حساب و بدهی مشتریان"], ["receipts", "دریافت‌ها"], ["checks-due", "چک‌های سررسیدشدهٔ وصول‌نشده"], ["credit-usage", "اعتبار تخصیص‌یافته و مصرف‌شده"]].map(([key, label]) => <li key={key}><Link href={`/admin/reports/${key}`} className="block px-5 py-3 transition-colors hover:bg-page">{label}</Link></li>)}</ul></Card></div>
      </div>
    </>
  );
}

type Payment = Schema["Payment"];
export function Payments({ out }: { out?: boolean }) {
  const { can } = useSession();
  const { money } = useMoney();
  const [open, setOpen] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("new") === "1");
  const [key, setKey] = useState(newKey);
  const [detail, setDetail] = useState<number | null>(null);
  const columns: Column<Payment>[] = [
    { key: "number", header: "شماره", primary: true, cell: (p) => <Ltr>{p.number}</Ltr> }, { key: "who", header: out ? "گیرنده" : "مشتری", cell: (p) => p.customer_name || p.counterparty || p.counter_account_name || "-" }, { key: "date", header: "تاریخ", sort: "paid_on", cell: (p) => formatDate(p.paid_on) }, { key: "method", header: "روش", cell: (p) => <>{p.method_display}{p.bank_account_title && <span className="block text-xs text-muted">{p.bank_account_title}</span>}</> },
    { key: "track", header: "پیگیری", cell: (p) => (p.tracking_number ? <Ltr>{p.tracking_number}</Ltr> : "-") }, { key: "status", header: "وضعیت", cell: (p) => <Status value={p.status} label={p.status_display} /> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (p) => money(p.amount) },
  ];
  const fields: FormField[] = [
    ...(out ? [{ name: "target", label: "پرداخت به", type: "select", required: true, options: [["customer", "مشتری (بازگشت وجه)"], ["account", "هزینه یا حساب دیگر"]] }, { name: "customer", label: "مشتری", type: "remote", required: true, source: SOURCES.customer, showIf: (v) => v.target === "customer" }, { name: "counter_account", label: "سرفصل حساب", type: "remote", required: true, source: SOURCES.account, showIf: (v) => v.target === "account" }] as FormField[]
      : [{ name: "customer", label: "مشتری", type: "remote", required: true, source: SOURCES.activeCustomer }, { name: "order", label: "بابت سفارش", type: "remote", source: SOURCES.order, hint: "خالی بماند، به حساب کلی می‌نشیند." }] as FormField[]),
    { name: "method", label: "روش", type: "select", required: true, options: METHODS }, { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }, { name: "paid_on", label: "تاریخ", type: "date", required: true }, { name: "bank_account", label: "حساب بانکی شرکت", type: "remote", required: true, source: SOURCES.bankAccount, showIf: needsBank }, { name: "tracking_number", label: "شماره پیگیری", required: true, ltr: true, showIf: needsBank },
    { name: "counterparty", label: out ? "نام گیرنده" : "نام واریزکننده" }, { name: "receipt", label: "تصویر رسید", type: "file" }, { name: "description", label: "شرح", type: "textarea" },
  ];
  return (
    <>
      <PageHeader title={out ? "پرداخت‌ها" : "دریافت‌ها"} description="ثبت اولیه در انتظار تأیید می‌ماند و سند حسابداری با تأیید صادر می‌شود.">{can("payments.create") && <Button onClick={() => { setKey(newKey()); setOpen(true); }}><Plus />{out ? "ثبت پرداخت" : "ثبت دریافت"}</Button>}</PageHeader>
      <DataTable endpoint="admin/payments/" key={out ? "out" : "in"} params={{ direction: out ? "out" : "in" }} columns={columns} onRow={(p) => setDetail(p.id)} search="شماره، پیگیری یا مشتری" empty="موردی ثبت نشده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: PAYMENT_STATE }, { name: "method", label: "روش", type: "select", options: [...METHODS, ["check", "چک"]] }, customerFilter, ...period("paid_on")]} />
      {open && <FormDialog open onClose={() => setOpen(false)} title={out ? "ثبت پرداخت" : "ثبت دریافت"} path="admin/payments/" multipart idempotencyKey={key} extra={{ direction: out ? "out" : "in" }} initial={{ method: "bank", paid_on: todayIso(), target: "customer" }} fields={fields} success="ثبت شد و در انتظار تأیید است." />}
      {detail !== null && <PaymentDetail id={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
function PaymentDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { can } = useSession();
  const { money } = useMoney();
  const [allocating, setAllocating] = useState(false);
  const { data: p, error } = useQuery({ queryKey: ["payment", id], queryFn: () => api<Payment>(`admin/payments/${id}/`) });
  const act = useAction(({ path, note }: { path: string; note: string }) => api(`admin/payments/${id}/${path}/`, { method: "POST", body: { note } }), { success: "انجام شد." });
  if (allocating && p) return <FormDialog open onClose={() => setAllocating(false)} title="تخصیص به سفارش" description={`مبلغ آزاد این پرداخت ${money(p.unallocated)} است.`} path={`admin/payments/${id}/allocate/`} success="تخصیص ثبت شد." initial={{ amount: p.unallocated }} fields={[{ name: "order", label: "سفارش", type: "remote", required: true, source: { ...SOURCES.order, params: { customer: p.customer ?? undefined } } }, { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }]} />;
  return (
    <Dialog open onOpenChange={onClose} size="lg" title={p ? `${p.direction_display} ${p.number}` : "جزئیات"}>
      {error ? <ErrorState error={error} /> : !p ? <PageSkeleton /> : <>
        <Details className="lg:grid-cols-3" items={[["مبلغ", money(p.amount)], ["وضعیت", <Status key="s" value={p.status} label={p.status_display} />], ["روش", p.method_display], ["مشتری", p.customer ? <Link className="underline" href={`/admin/customers/${p.customer}`}>{p.customer_name}</Link> : "-"], ["سفارش", p.order ? <Link className="underline" href={`/admin/orders/${p.order}`}><Ltr>{p.order_number}</Ltr></Link> : "-"], ["تاریخ پرداخت", formatDate(p.paid_on)], ["حساب شرکت", p.bank_account_title], ["شماره پیگیری", p.tracking_number && <Ltr>{p.tracking_number}</Ltr>], ["طرف حساب", p.counterparty || p.counter_account_name], ["تخصیص‌نیافته", money(p.unallocated)], ["بررسی‌کننده", p.reviewed_by_name], ["زمان بررسی", formatDateTime(p.reviewed_at)], ["شرح", p.description], ["توضیح بررسی", p.review_note]]} />
        <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">
          {p.receipt_url && <Button asChild variant="outline"><a href={p.receipt_url} target="_blank" rel="noreferrer">تصویر رسید</a></Button>}{p.receipt_document && can("invoices.view") && <Button asChild variant="outline"><Link href={`/admin/invoices/${p.receipt_document}`}>رسید صادرشده</Link></Button>}
          {can("payments.approve") && p.status === "pending" && <><ConfirmButton title={`تأیید ${p.direction_display}`} description={`${money(p.amount)} در دفتر ثبت می‌شود و پس از آن فقط با سند برگشتی اصلاح می‌شود.`} reason="optional" confirmLabel="تأیید" onConfirm={(note) => act.mutateAsync({ path: "approve", note })}>تأیید</ConfirmButton><ConfirmButton variant="dangerOutline" title="رد پرداخت" reason="required" reasonLabel="دلیل رد" confirmLabel="رد" danger onConfirm={(note) => act.mutateAsync({ path: "reject", note })}>رد</ConfirmButton></>}
          {can("payments.approve") && p.status === "approved" && Number(p.unallocated) > 0 && p.customer && p.direction === "in" && <Button variant="outline" onClick={() => setAllocating(true)}>تخصیص به سفارش</Button>}
          {can("payments.approve") && p.status === "approved" && p.method !== "check" && <ConfirmButton variant="dangerOutline" title="برگشت پرداخت" description="یک سند معکوس صادر می‌شود و سند اصلی دست‌نخورده می‌ماند." reason="required" reasonLabel="دلیل برگشت" confirmLabel="ثبت برگشت" danger onConfirm={(note) => act.mutateAsync({ path: "reverse", note })}>برگشت پرداخت</ConfirmButton>}
        </div></>}
    </Dialog>
  );
}

type Account = Schema["Account"];
export function Accounts() {
  const { money } = useMoney();
  const columns: Column<Account>[] = [{ key: "name", header: "مشتری", primary: true, sort: "customer__business_name", cell: (a) => a.customer_name }, { key: "code", header: "کد", cell: (a) => <Ltr>{a.customer_code}</Ltr> }, { key: "type", header: "نوع", cell: (a) => a.customer_type_display }, { key: "debit", header: "بدهکار", sort: "total_debit", end: true, cell: (a) => money(a.total_debit, false) }, { key: "credit", header: "بستانکار", end: true, cell: (a) => money(a.total_credit, false) }, { key: "limit", header: "سقف اعتبار", sort: "credit_limit", end: true, cell: (a) => money(a.credit_limit, false) }, { key: "balance", header: "مانده", sort: "balance", end: true, cell: (a) => <strong className={Number(a.balance) > 0 ? "text-wait" : ""}>{money(a.balance)}</strong> }];
  return <><PageHeader title="حساب مشتریان" description="ماندهٔ مثبت یعنی مشتری بدهکار است." /><DataTable endpoint="admin/accounts/" columns={columns} ordering="-balance" href={(a) => `/admin/finance/accounts/${a.id}`} search="نام، کد یا موبایل" filters={[{ name: "customer__customer_type", label: "نوع مشتری", type: "select", options: CUSTOMER_TYPES }, { name: "balance__gt", label: "بدهکاران", type: "select", options: [["0", "فقط بدهکار"]] }, { name: "balance__lt", label: "بستانکاران", type: "select", options: [["0", "فقط بستانکار"]] }]} /></>;
}
type AccountDetail = Account & { credit: FinanceSummary; limit_history: { id: number; old_limit: string; new_limit: string; reason: string; user_name: string; created_at: string }[] };
export function AccountPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const { money } = useMoney();
  const [dialog, setDialog] = useState<"limit" | "opening" | null>(null);
  const { data: a, error, refetch } = useQuery({ queryKey: ["account", id], queryFn: () => api<AccountDetail>(`admin/accounts/${id}/`) });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!a) return <PageSkeleton />;
  const columns: Column<Schema["Transaction"]>[] = [{ key: "description", header: "شرح", primary: true, cell: (t) => toFa(t.description) }, { key: "date", header: "تاریخ", cell: (t) => formatDate(t.date) }, { key: "journal", header: "سند", cell: (t) => <Ltr>{t.journal_number}</Ltr> }, { key: "debit", header: "بدهکار", end: true, cell: (t) => (Number(t.debit) ? money(t.debit, false) : "-") }, { key: "credit", header: "بستانکار", end: true, cell: (t) => (Number(t.credit) ? money(t.credit, false) : "-") }, { key: "balance", header: "مانده", end: true, cell: (t) => money(t.balance_after, false) }];
  return (
    <>
      <PageHeader title={a.customer_name} crumbs={[{ label: "حساب مشتریان", href: "/admin/finance/accounts" }, { label: a.customer_code }]}>{can("credits.manage") && a.customer_type === "credit" && <Button onClick={() => setDialog("limit")}>تغییر سقف اعتبار</Button>}{can("accounting.post") && <Button variant="outline" onClick={() => setDialog("opening")}>ماندهٔ اول دوره</Button>}{can("reports.finance") && <Button asChild variant="outline"><Link href={`/admin/reports/account-statement?customer=${a.customer}`}>صورتحساب</Link></Button>}</PageHeader>
      <div className="grid gap-4">
        <StatGrid><Stat label="مانده" value={money(a.credit.balance)} tone={Number(a.credit.balance) > 0 ? "wait" : undefined} /><Stat label="سقف اعتبار" value={money(a.credit.credit_limit)} /><Stat label="مصرف‌شده" value={money(a.credit.used_credit)} note={`سفارش باز ${money(a.credit.open_orders)}، چک وصول‌نشده ${money(a.credit.outstanding_checks)}`} /><Stat label="باقی‌مانده" value={money(a.credit.available_credit)} tone={Number(a.credit.available_credit) < 0 ? "bad" : undefined} /></StatGrid>
        {can("finance.view") && <DataTable endpoint={`admin/accounts/${id}/transactions/`} columns={columns} search={false} exportable={false} empty="گردشی ثبت نشده است" />}
        <Card title="تاریخچهٔ سقف اعتبار" flush>{a.limit_history.length ? <ul className="divide-y">{a.limit_history.map((h) => <li key={h.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm"><span>{h.reason}<span className="block text-xs text-muted">{h.user_name}، {formatDateTime(h.created_at)}</span></span><span className="nums">{money(h.old_limit, false)} ← {money(h.new_limit)}</span></li>)}</ul> : <Empty title="تغییری ثبت نشده است" />}</Card>
      </div>
      {dialog === "limit" && <FormDialog open onClose={() => setDialog(null)} title="تغییر سقف اعتبار" path={`admin/accounts/${id}/credit-limit/`} initial={{ credit_limit: a.credit.credit_limit }} success="سقف اعتبار ثبت شد." fields={[{ name: "credit_limit", label: "سقف اعتبار", type: "money", required: true }, { name: "reason", label: "دلیل", type: "textarea", required: true }]} />}
      {dialog === "opening" && <FormDialog open onClose={() => setDialog(null)} title="ماندهٔ اول دوره" path={`admin/accounts/${id}/opening-balance/`} success="ماندهٔ اول دوره ثبت شد." transform={(b) => ({ amount: b.side === "credit" ? `-${b.amount}` : b.amount })} initial={{ side: "debit" }} fields={[{ name: "side", label: "وضعیت", type: "select", required: true, options: [["debit", "مشتری بدهکار است"], ["credit", "مشتری بستانکار است"]] }, { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }]} />}
    </>
  );
}

export function Credits() {
  const { can } = useSession();
  const { money } = useMoney();
  const [approving, setApproving] = useState<Schema["CreditRequest"] | null>(null);
  const reject = useAction(({ id, response }: { id: number; response: string }) => api(`admin/credit-requests/${id}/review/`, { method: "POST", body: { approve: false, response } }), { success: "درخواست رد شد." });
  const columns: Column<Schema["CreditRequest"]>[] = [{ key: "customer", header: "مشتری", primary: true, cell: (r) => r.customer_name }, { key: "date", header: "تاریخ", cell: (r) => formatDate(r.created_at) }, { key: "reason", header: "دلیل", cell: (r) => r.reason }, { key: "current", header: "سقف فعلی", end: true, cell: (r) => money(r.current_limit) }, { key: "requested", header: "درخواستی", end: true, cell: (r) => money(r.requested_limit) }, { key: "approved", header: "تأییدشده", end: true, cell: (r) => money(r.approved_limit) }, { key: "status", header: "وضعیت", cell: (r) => <Status value={r.status} label={r.status_display} /> }];
  return (
    <>
      <PageHeader title="درخواست‌های اعتبار"><Button asChild variant="outline"><Link href="/admin/finance/accounts?sort=-credit_limit">سقف اعتبار مشتریان</Link></Button></PageHeader>
      <DataTable endpoint="admin/credit-requests/" columns={columns} search="نام مشتری" empty="درخواستی نرسیده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: PAYMENT_STATE.slice(0, 3) }, customerFilter]} actions={can("credits.manage") ? (r) => r.status === "pending" && <><Button size="sm" onClick={() => setApproving(r)}>تأیید</Button><ConfirmButton size="sm" variant="dangerOutline" title="رد درخواست اعتبار" reason="required" reasonLabel="دلیل رد" confirmLabel="رد" danger onConfirm={(response) => reject.mutateAsync({ id: r.id, response })}>رد</ConfirmButton></> : undefined} />
      {approving && <FormDialog open onClose={() => setApproving(null)} title={`تأیید اعتبار ${approving.customer_name}`} path={`admin/credit-requests/${approving.id}/review/`} extra={{ approve: true }} success="سقف اعتبار ثبت شد." initial={{ approved_limit: approving.requested_limit }} fields={[{ name: "approved_limit", label: "سقف تأییدشده", type: "money", required: true, min: 1 }, { name: "response", label: "پاسخ به مشتری", type: "textarea" }]} />}
    </>
  );
}

type Check = Omit<Schema["Check"], "history" | "allowed_transitions"> & { allowed_transitions: { value: string; label: string }[]; history: { id: number; label: string; note: string; user_name: string | null; created_at: string }[] };
export function Checks() {
  const { can } = useSession();
  const { money } = useMoney();
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const today = todayIso();
  const columns: Column<Check>[] = [{ key: "number", header: "شماره چک", primary: true, cell: (c) => <Ltr>{c.number}</Ltr> }, { key: "customer", header: "مشتری", cell: (c) => c.customer_name }, { key: "bank", header: "بانک", cell: (c) => c.bank }, { key: "issuer", header: "صادرکننده", cell: (c) => c.issuer_name, hideOnMobile: true }, { key: "due", header: "سررسید", sort: "due_date", cell: (c) => <span className={c.due_date < today && ["approved", "deposited"].includes(c.status ?? "") ? "text-bad" : ""}>{formatDate(c.due_date)}</span> }, { key: "status", header: "وضعیت", cell: (c) => <Status value={c.status} label={c.status_display} /> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (c) => money(c.amount) }];
  return (
    <>
      <PageHeader title="چک‌ها">{can("checks.manage") && <Button onClick={() => setAdding(true)}><Plus />ثبت چک</Button>}</PageHeader>
      <DataTable endpoint="admin/checks/" columns={columns} onRow={(c) => setDetail(c.id)} search="شماره، صیادی، بانک یا مشتری" empty="چکی ثبت نشده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: CHECK_STATUS }, customerFilter, ...period("due_date")]} />
      {adding && <FormDialog open onClose={() => setAdding(false)} title="ثبت چک دریافتی" path="admin/checks/" success="چک ثبت شد." fields={[{ name: "customer", label: "مشتری", type: "remote", required: true, source: SOURCES.activeCustomer }, { name: "order", label: "بابت سفارش", type: "remote", source: SOURCES.order }, { name: "number", label: "شماره چک", required: true, ltr: true }, { name: "sayad_id", label: "شناسهٔ صیادی", ltr: true }, { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }, { name: "due_date", label: "تاریخ سررسید", type: "date", required: true }, { name: "bank", label: "بانک", required: true }, { name: "branch", label: "شعبه" }, { name: "issuer_name", label: "نام صادرکننده", required: true }, { name: "image", label: "تصویر چک", type: "file" }, { name: "description", label: "توضیح", type: "textarea" }]} />}
      {detail !== null && <CheckDetail id={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
const CHECK_NOTE: Record<string, string> = { approved: "حساب مشتری بستانکار و چک در اسناد دریافتنی ثبت می‌شود.", cleared: "مبلغ به حساب بانکی انتخاب‌شده می‌نشیند.", bounced: "مبلغ به بدهی مشتری برمی‌گردد." };
function CheckDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { can } = useSession();
  const { money } = useMoney();
  const [to, setTo] = useState<{ value: string; label: string } | null>(null);
  const { data: c, error } = useQuery({ queryKey: ["check", id], queryFn: () => api<Check>(`admin/checks/${id}/`) });
  if (to) return <FormDialog open onClose={() => setTo(null)} title={`تغییر وضعیت به «${to.label}»`} description={CHECK_NOTE[to.value]} path={`admin/checks/${id}/status/`} extra={{ status: to.value }} submitLabel="ثبت" success="وضعیت چک ثبت شد." initial={{ bank_account: c?.bank_account }} fields={[...(["deposited", "cleared"].includes(to.value) ? [{ name: "bank_account", label: "حساب بانکی", type: "remote", required: true, source: SOURCES.bankAccount, initialLabel: c?.bank_account_title } as FormField] : []), { name: "note", label: "توضیح", type: "textarea", required: ["bounced", "rejected", "returned"].includes(to.value) }]} />;
  return (
    <Dialog open onOpenChange={onClose} size="lg" title={c ? `چک ${c.number}` : "چک"}>
      {error ? <ErrorState error={error} /> : !c ? <PageSkeleton /> : <>
        <Details className="lg:grid-cols-3" items={[["مبلغ", money(c.amount)], ["وضعیت", <Status key="s" value={c.status} label={c.status_display} />], ["سررسید", formatDate(c.due_date)], ["مشتری", c.customer_name], ["صادرکننده", c.issuer_name], ["بانک و شعبه", [c.bank, c.branch].filter(Boolean).join("، ")], ["شناسهٔ صیادی", c.sayad_id && <Ltr>{c.sayad_id}</Ltr>], ["سفارش", c.order_number && <Ltr>{c.order_number}</Ltr>], ["حساب بانکی", c.bank_account_title], ["توضیح", c.description]]} />
        {c.image_url && <Button asChild variant="outline" size="sm" className="mt-4"><a href={c.image_url} target="_blank" rel="noreferrer">تصویر چک</a></Button>}
        <ol className="mt-5 grid gap-3 border-t pt-4 text-sm">{c.history.map((h) => <li key={h.id} className="border-s-2 border-line ps-4"><span className="font-medium text-title">{h.label}</span>{h.note && `، ${h.note}`}<span className="block text-xs text-muted">{formatDateTime(h.created_at)}{h.user_name && `، ${h.user_name}`}</span></li>)}</ol>
        {can("checks.manage") && c.allowed_transitions.length > 0 && <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4"><span className="text-sm text-muted">تغییر وضعیت به:</span>{c.allowed_transitions.map((t) => <Button key={t.value} size="sm" variant={["bounced", "rejected", "returned"].includes(t.value) ? "dangerOutline" : "outline"} onClick={() => setTo(t)}>{t.label}</Button>)}</div>}</>}
    </Dialog>
  );
}

export function Bank() {
  const { can } = useSession();
  const { money } = useMoney();
  const [tab, setTab] = useState<"tx" | "accounts">("tx");
  const [adding, setAdding] = useState(false);
  const act = useAction(({ id, path, note }: { id: number; path: string; note: string }) => api(`admin/bank-transactions/${id}/${path}/`, { method: "POST", body: { note } }), { success: "انجام شد." });
  const columns: Column<Schema["BankTransaction"]>[] = [{ key: "number", header: "شماره", primary: true, cell: (t) => <Ltr>{t.number}</Ltr> }, { key: "type", header: "نوع", cell: (t) => t.transaction_type_display }, { key: "date", header: "تاریخ", sort: "transaction_date", cell: (t) => formatDate(t.transaction_date) }, { key: "bank", header: "حساب", cell: (t) => t.bank_account_title }, { key: "who", header: "طرف حساب", cell: (t) => t.customer_name || t.counterparty || t.counter_account_name || "-" }, { key: "track", header: "پیگیری", cell: (t) => <Ltr>{t.tracking_number || "-"}</Ltr> }, { key: "status", header: "وضعیت", cell: (t) => <Status value={t.status} label={t.status_display} /> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (t) => money(t.amount) }];
  return (
    <>
      <PageHeader title="تراکنش‌ها و حساب‌های بانکی">{tab === "tx" && can("bank.manage") && <Button onClick={() => setAdding(true)}><Plus />ثبت تراکنش</Button>}</PageHeader>
      <Tabs value={tab} onChange={setTab} items={[{ value: "tx", label: "تراکنش‌ها" }, { value: "accounts", label: "حساب‌های شرکت" }]} />
      {tab === "tx" ? <DataTable endpoint="admin/bank-transactions/" columns={columns} search="شماره، پیگیری یا طرف حساب" empty="تراکنشی ثبت نشده است" filters={[{ name: "bank_account", label: "حساب", type: "remote", source: SOURCES.bankAccount }, { name: "transaction_type", label: "نوع", type: "select", options: [["deposit", "واریز"], ["withdrawal", "برداشت"]] }, { name: "status", label: "وضعیت", type: "select", options: [["pending", "در انتظار تأیید"], ["verified", "تأییدشده"], ["rejected", "ردشده"]] }, customerFilter, ...period("transaction_date")]}
        actions={(t) => <>{t.receipt_url && <Button asChild size="sm" variant="ghost"><a href={t.receipt_url} target="_blank" rel="noreferrer">رسید</a></Button>}{can("bank.manage") && t.status === "pending" && <><ConfirmButton size="sm" title="تأیید تراکنش" description="سند حسابداری صادر می‌شود." reason="optional" confirmLabel="تأیید" onConfirm={(note) => act.mutateAsync({ id: t.id, path: "verify", note })}>تأیید</ConfirmButton><ConfirmButton size="sm" variant="dangerOutline" title="رد تراکنش" reason="required" reasonLabel="دلیل رد" confirmLabel="رد" danger onConfirm={(note) => act.mutateAsync({ id: t.id, path: "reject", note })}>رد</ConfirmButton></>}</>} />
        : <Crud<Schema["BankAccount"]> embedded id="b" title="حساب‌های بانکی" noun="حساب" endpoint="admin/bank-accounts/" need="bank.manage" name={(a) => a.title} initial={{ is_active: true }} columns={[{ key: "title", header: "عنوان", primary: true, cell: (a) => a.title }, { key: "bank", header: "بانک", cell: (a) => a.bank_name }, { key: "holder", header: "صاحب حساب", cell: (a) => a.holder_name || "-" }, { key: "number", header: "شماره حساب", cell: (a) => <Ltr>{a.account_number || a.iban || "-"}</Ltr> }, { key: "show", header: "نمایش به مشتری", cell: (a) => (a.show_to_customers ? "بله" : "خیر") }, { key: "active", header: "وضعیت", cell: (a) => (a.is_active ? "فعال" : "غیرفعال") }, { key: "balance", header: "موجودی دفتری", end: true, cell: (a) => money(a.balance) }]}
          fields={[{ name: "title", label: "عنوان", required: true }, { name: "bank_name", label: "نام بانک", required: true }, { name: "holder_name", label: "صاحب حساب" }, { name: "account_number", label: "شماره حساب", ltr: true }, { name: "iban", label: "شبا", ltr: true }, { name: "card_number", label: "شماره کارت", ltr: true }, { name: "show_to_customers", label: "نمایش به مشتری برای واریز", type: "checkbox" }, { name: "is_active", label: "فعال", type: "checkbox" }]} />}
      {adding && <FormDialog open onClose={() => setAdding(false)} title="ثبت تراکنش بانکی" path="admin/bank-transactions/" multipart initial={{ transaction_type: "deposit", transaction_date: todayIso(), target: "customer" }} fields={[{ name: "transaction_type", label: "نوع", type: "select", required: true, options: [["deposit", "واریز"], ["withdrawal", "برداشت"]] }, { name: "bank_account", label: "حساب شرکت", type: "remote", required: true, source: SOURCES.bankAccount }, { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }, { name: "transaction_date", label: "تاریخ", type: "date", required: true }, { name: "target", label: "طرف حساب", type: "select", required: true, options: [["customer", "مشتری"], ["account", "سرفصل دیگر"]] }, { name: "customer", label: "مشتری", type: "remote", required: true, source: SOURCES.customer, showIf: (v) => v.target === "customer" }, { name: "counter_account", label: "سرفصل حساب", type: "remote", required: true, source: SOURCES.account, showIf: (v) => v.target === "account" }, { name: "tracking_number", label: "شماره پیگیری", required: true, ltr: true }, { name: "counterparty", label: "نام طرف مقابل" }, { name: "receipt", label: "تصویر رسید", type: "file" }, { name: "description", label: "شرح", type: "textarea" }]} />}
    </>
  );
}
