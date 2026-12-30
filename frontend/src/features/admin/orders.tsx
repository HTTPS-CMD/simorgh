"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable, type Filter } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, RemoteSelect, Select, Textarea } from "@/components/ui/controls";
import { Badge, Card, Details, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api, newKey } from "@/lib/api/client";
import type { Quote, Schema, StaffOrder } from "@/lib/api/types";
import { formatDate, formatDateTime, formatNumber, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { ORDER_STATUS, OrderDocuments, OrderHistory, OrderItems, OrderProgress, PAYMENT_STATUS, PaymentBadges } from "../order-parts";
import { CUSTOMER_TYPES, SOURCES } from "./sources";

const SYNC = [["not_required", "نیاز ندارد"], ["pending", "در صف"], ["synced", "ثبت‌شده"], ["failed", "ناموفق"]] as const;
export function OrdersTable({ params, status }: { params?: Record<string, string>; status?: string }) {
  const { money } = useMoney();
  const { can } = useSession();
  const columns: Column<Schema["StaffOrderList"]>[] = [
    { key: "number", header: "شماره", primary: true, sort: "number", cell: (o) => <Ltr>{o.number}</Ltr> }, ...(params?.customer ? [] : [{ key: "customer", header: "مشتری", cell: (o: Schema["StaffOrderList"]) => <>{o.customer_name}<span className="block text-xs text-muted">{o.customer_type_display}</span></> }]),
    { key: "date", header: "تاریخ", sort: "created_at", cell: (o) => formatDate(o.created_at) }, { key: "status", header: "وضعیت", cell: (o) => <span className="inline-flex flex-wrap gap-1"><Status value={o.status} label={o.status_display} />{o.pending_changes ? <Badge tone="wait">درخواست تغییر</Badge> : null}</span> },
    { key: "pay", header: "پرداخت", cell: (o) => <Status value={o.payment_status} label={o.payment_status_display} /> }, { key: "count", header: "اقلام", cell: (o) => toFa(o.item_count ?? 0), hideOnMobile: true }, { key: "total", header: "مبلغ", sort: "total", end: true, cell: (o) => money(o.total) },
  ];
  const filters: Filter[] = [...(status ? [] : [{ name: "status", label: "وضعیت", type: "select", options: ORDER_STATUS } as Filter]), { name: "payment_status", label: "پرداخت", type: "select", options: PAYMENT_STATUS },
    ...(params?.customer ? [] : [...(can("customers.view") ? [{ name: "customer", label: "مشتری", type: "remote", source: SOURCES.customer } as Filter] : []), { name: "customer_type", label: "نوع مشتری", type: "select", options: CUSTOMER_TYPES } as Filter]), { name: "parsian_sync_status", label: "ارسال به پارسیان", type: "select", options: SYNC },
    { name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }];
  return <DataTable endpoint="admin/orders/" params={{ ...params, ...(status ? { status } : {}) }} columns={columns} filters={filters} href={(o) => `/admin/orders/${o.id}`} search="شماره سفارش، نام یا موبایل مشتری" empty="سفارشی نیست" />;
}
export function Orders() {
  const { status } = useParams<{ status?: string }>();
  const { can } = useSession();
  const label = ORDER_STATUS.find(([s]) => s === status)?.[1];
  return <><PageHeader title={label ? `سفارش‌های ${label}` : "سفارش‌ها"}>{can("orders.create") && <Button asChild><Link href="/admin/orders/new"><Plus />ثبت سفارش</Link></Button>}</PageHeader><OrdersTable key={status ?? "all"} status={label && status} /></>;
}

export function ChangeRequests() {
  const { can } = useSession();
  const review = useAction(({ id, ...body }: { id: number; approve: boolean; response: string }) => api(`admin/change-requests/${id}/review/`, { method: "POST", body }), { success: "پاسخ ثبت شد." });
  const columns: Column<Schema["ChangeRequest"]>[] = [
    { key: "order", header: "سفارش", primary: true, cell: (c) => <Ltr>{c.order_number}</Ltr> }, { key: "customer", header: "مشتری", cell: (c) => c.customer_name }, { key: "kind", header: "درخواست", cell: (c) => <ChangeSummary change={c} /> }, { key: "date", header: "تاریخ", cell: (c) => formatDate(c.created_at) }, { key: "status", header: "وضعیت", cell: (c) => <Status value={c.status} label={c.status_display} /> },
  ];
  return <><PageHeader title="درخواست‌های تغییر سفارش" /><DataTable endpoint="admin/change-requests/" columns={columns} href={(c) => `/admin/orders/${c.order}`} search="شماره سفارش یا مشتری" empty="درخواستی نرسیده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: [["pending", "در انتظار بررسی"], ["approved", "تأییدشده"], ["rejected", "ردشده"]] }]}
    actions={can("orders.changes") ? (c) => c.status === "pending" && <ReviewButtons change={c} run={review.mutateAsync} /> : undefined} /></>;
}
const ChangeSummary = ({ change: c }: { change: Schema["ChangeRequest"] }) => <span>{c.kind_display}{((c.items ?? []) as { name: string; quantity: number; old_quantity: number }[]).map((i, n) => <span key={n} className="block text-xs text-muted">{i.name}: {c.kind === "add_item" ? `${toFa(i.quantity)} عدد` : `از ${toFa(i.old_quantity)} به ${toFa(i.quantity)}`}</span>)}{c.reason && <span className="block text-xs text-muted">{c.reason}</span>}</span>;
const ReviewButtons = ({ change, run }: { change: Schema["ChangeRequest"]; run: (b: { id: number; approve: boolean; response: string }) => Promise<unknown> }) => <>
  <ConfirmButton size="sm" title="تأیید درخواست تغییر" description={change.kind === "cancel" ? "سفارش لغو و رزرو کالاها آزاد می‌شود." : "مبلغ سفارش و رزرو انبار با قیمت‌های امروز اصلاح می‌شود."} reason="optional" reasonLabel="پاسخ به مشتری" confirmLabel="تأیید" onConfirm={(response) => run({ id: change.id, approve: true, response })}>تأیید</ConfirmButton>
  <ConfirmButton size="sm" variant="dangerOutline" title="رد درخواست تغییر" reason="required" reasonLabel="دلیل رد" confirmLabel="رد" danger onConfirm={(response) => run({ id: change.id, approve: false, response })}>رد</ConfirmButton></>;

const NEXT: Record<string, [string, string]> = { approved: ["preparing", "شروع آماده‌سازی"], preparing: ["ready", "آمادهٔ ارسال شد"], ready: ["shipped", "ثبت ارسال"], shipped: ["delivered", "ثبت تحویل"] };
const NEXT_NOTE: Record<string, string> = { shipped: "حوالهٔ خروج ثبت و موجودی کسر می‌شود. اگر فاکتور صادر نشده باشد، صادر می‌شود." };
export function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const { money } = useMoney();
  const [dialog, setDialog] = useState<"approve" | "advance" | null>(null);
  const [note, setNote] = useState("");
  const { data: o, error, refetch } = useQuery({ queryKey: ["order", id], queryFn: () => api<StaffOrder>(`admin/orders/${id}/`) });
  const act = useAction(({ path, body }: { path: string; body?: unknown }) => api(path.startsWith("admin/") ? path : `admin/orders/${id}/${path}/`, { method: "POST", body }), { success: "انجام شد." });
  const addNote = useAction(() => api(`admin/orders/${id}/notes/`, { method: "POST", body: { text: note } }), { success: "یادداشت ثبت شد.", onDone: () => setNote("") });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!o) return <PageSkeleton />;
  const status = o.status ?? "", next = NEXT[status], change = o.change_requests.find((c) => c.status === "pending");
  const advanceFields: FormField[] = [...(next?.[0] === "shipped" ? [{ name: "carrier", label: "شرکت حمل" }, { name: "tracking_code", label: "کد رهگیری", ltr: true }] as FormField[] : []), ...(next?.[0] === "delivered" ? [{ name: "receiver_name", label: "نام تحویل‌گیرنده" }] as FormField[] : []), { name: "note", label: "توضیح", type: "textarea" }];
  return (
    <>
      <PageHeader crumbs={[{ label: "سفارش‌ها", href: "/admin/orders" }, { label: toFa(o.number) }]} title={<><Ltr>{o.number}</Ltr><PaymentBadges order={o} /></>} description={`${o.customer_name}، ${formatDateTime(o.submitted_at ?? o.created_at)}`}>
        {status === "draft" && can("orders.create") && <Button loading={act.isPending} onClick={() => act.mutate({ path: "submit" })}>ارسال برای بررسی</Button>}
        {status === "pending_review" && can("orders.approve") && <Button onClick={() => setDialog("approve")}>تأیید سفارش</Button>}
        {status === "pending_review" && can("orders.reject") && <ConfirmButton variant="dangerOutline" title="رد سفارش" reason="required" reasonLabel="دلیل رد، برای مشتری نمایش داده می‌شود" confirmLabel="رد سفارش" danger onConfirm={(text) => act.mutateAsync({ path: "reject", body: { note: text } })}>رد سفارش</ConfirmButton>}
        {status === "awaiting_payment" && can("credits.manage") && <ConfirmButton variant="outline" title="تبدیل به خرید اعتباری" description={`اعتبار باقی‌ماندهٔ مشتری ${money(o.credit.available)} است.`} confirmLabel="خرید اعتباری" onConfirm={() => act.mutateAsync({ path: "use-credit" })}>خرید اعتباری</ConfirmButton>}
        {next && can("orders.fulfill") && <Button onClick={() => setDialog("advance")}>{next[1]}</Button>}
        {!o.invoiced_at && ["preparing", "ready"].includes(status) && can("invoices.create") && <ConfirmButton variant="outline" title="صدور فاکتور فروش" description="پس از صدور، اقلام و مبلغ سفارش قابل تغییر نیست." confirmLabel="صدور فاکتور" onConfirm={() => act.mutateAsync({ path: "admin/invoices/", body: { order: o.id } })}>صدور فاکتور</ConfirmButton>}
        {!o.invoiced_at && ["draft", "pending_review", "approved", "awaiting_payment", "preparing", "ready"].includes(status) && can("orders.cancel") && <ConfirmButton variant="dangerOutline" title="لغو سفارش" description="رزرو کالاها آزاد می‌شود. وجه دریافت‌شده در حساب مشتری بستانکار می‌ماند." reason="required" reasonLabel="دلیل لغو" confirmLabel="لغو سفارش" danger onConfirm={(text) => act.mutateAsync({ path: "cancel", body: { note: text } })}>لغو سفارش</ConfirmButton>}
      </PageHeader>
      <div className="grid gap-4">
        {status !== "draft" && <OrderProgress order={o} />}
        {change && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-wait/30 bg-wait-soft px-5 py-3 text-sm"><ChangeSummary change={change} />{can("orders.changes") && <span className="flex gap-2"><ReviewButtons change={change} run={({ id: changeId, ...body }) => act.mutateAsync({ path: `admin/change-requests/${changeId}/review/`, body })} /></span>}</div>}
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="grid gap-4">
            <OrderItems order={o} stock={o.stock} />
            <Card title="یادداشت‌های داخلی">
              {o.notes.length > 0 && <ul className="mb-4 grid gap-3 text-sm">{o.notes.map((n) => <li key={n.id} className="border-s-2 border-line ps-4"><p className="whitespace-pre-line">{n.text}</p><p className="text-xs text-muted">{n.user_name}، {formatDateTime(n.created_at)}</p></li>)}</ul>}
              {can("orders.notes") ? <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }}><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} aria-label="یادداشت تازه" placeholder="مشتری این یادداشت را نمی‌بیند" /><Button type="submit" variant="outline" disabled={!note.trim()} loading={addNote.isPending}>ثبت</Button></form> : !o.notes.length && <p className="text-sm text-muted">یادداشتی نیست.</p>}
            </Card>
          </div>
          <div className="grid gap-4">
            <Card title="مشتری" action={can("customers.view") && <Link href={`/admin/customers/${o.customer}`} className="text-sm font-medium text-title hover:underline">پرونده</Link>}><Details className="sm:grid-cols-1" items={[["نام", `${o.customer_name} (${o.customer_type_display})`], ["موبایل", <Ltr key="m">{o.customer_mobile}</Ltr>], ["روش پرداخت", o.payment_method_display], ...(Number(o.credit.limit) > 0 ? [["اعتبار باقی‌مانده", <span key="c" className={o.payment_method === "credit" && !o.credit.fits && status === "pending_review" ? "text-bad" : ""}>{money(o.credit.available)} از {money(o.credit.limit)}</span>] as [string, React.ReactNode]] : []), ["توضیح مشتری", o.customer_note]]} /></Card>
            <Card title="ارسال و مسئولان"><Details className="sm:grid-cols-1" items={[["نشانی تحویل", o.shipping_address], ["شرکت حمل", o.carrier], ["کد رهگیری", o.tracking_code && <Ltr>{o.tracking_code}</Ltr>], ["تحویل‌گیرنده", o.receiver_name], ["کارشناس فروش", o.sales_employee_name], ["کارشناس مالی", o.finance_employee_name], ["ارسال به پارسیان", o.parsian_sync_status_display]].filter(([, v]) => v) as [string, React.ReactNode][]} /></Card>
            <OrderDocuments invoices={o.invoices} base="/admin/invoices" />
            <OrderHistory events={o.history} />
          </div>
        </div>
      </div>
      {dialog === "approve" && <FormDialog open onClose={() => setDialog(null)} title="تأیید سفارش" description="کالاها رزرو می‌شود، پیش‌فاکتور صادر می‌شود و مشتری خبر می‌گیرد." path={`admin/orders/${id}/approve/`} submitLabel="تأیید سفارش" success="سفارش تأیید شد." initial={{ shipping_cost: o.shipping_cost }} fields={[{ name: "shipping_cost", label: "هزینهٔ حمل", type: "money" }, { name: "note", label: "توضیح", type: "textarea" }]} />}
      {dialog === "advance" && next && <FormDialog open onClose={() => setDialog(null)} title={next[1]} description={NEXT_NOTE[next[0]]} path={`admin/orders/${id}/advance/`} submitLabel="ثبت" success="وضعیت سفارش ثبت شد." extra={{ status: next[0] }} fields={advanceFields} />}
    </>
  );
}

type Line = { product: string; quantity: string };
export function NewOrder() {
  const router = useRouter();
  const { money } = useMoney();
  const [key] = useState(newKey);
  const [customer, setCustomer] = useState(useSearchParams().get("customer") ?? "");
  const [lines, setLines] = useState<Line[]>([]);
  const [picker, setPicker] = useState(0);
  const [picked, setMethod] = useState("cash");
  const buyer = useQuery({ queryKey: ["customer", customer], queryFn: () => api<{ customer_type: string }>(`admin/customers/${customer}/`), enabled: Boolean(customer) }).data;
  const onCredit = buyer?.customer_type === "credit", method = onCredit ? picked : "cash";
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const items = lines.filter((l) => Number(l.quantity) > 0).map((l) => ({ product: Number(l.product), quantity: Number(l.quantity) }));
  const quote = useQuery({ queryKey: ["staff-quote", customer, items], queryFn: () => api<Quote>("admin/orders/quote/", { method: "POST", body: { customer: Number(customer), items } }), enabled: Boolean(customer && items.length), placeholderData: keepPreviousData });
  const save = useAction((draft: boolean) => api<StaffOrder>("admin/orders/", { method: "POST", body: { customer: Number(customer), items, payment_method: method, address, note, draft }, idempotencyKey: key }), { success: "سفارش ثبت شد.", onDone: (o) => router.push(`/admin/orders/${o.id}`) });
  const q = quote.data;
  return (
    <>
      <PageHeader title="ثبت سفارش برای مشتری" crumbs={[{ label: "سفارش‌ها", href: "/admin/orders" }, { label: "جدید" }]} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="grid gap-4">
          <Card><Field label="مشتری" required>{(p) => <RemoteSelect {...p} source={SOURCES.activeCustomer} value={customer} onChange={setCustomer} />}</Field></Card>
          <Card title="کالاها" flush>
            <div className="border-b p-4"><RemoteSelect key={picker} aria-label="افزودن کالا" placeholder={customer ? "نام یا کد کالا را جستجو کنید" : "ابتدا مشتری را انتخاب کنید"} source={SOURCES.product} value="" onChange={(id) => { if (!id || !customer) return; setLines((all) => all.some((l) => l.product === id) ? all : [...all, { product: id, quantity: "1" }]); setPicker((n) => n + 1); }} /></div>
            {quote.error && <p role="alert" className="px-5 py-3 text-sm text-bad">{quote.error.message}</p>}
            {lines.length === 0 ? <Empty title="کالایی اضافه نشده است" /> : <ul className="divide-y">{lines.map((l) => { const x = q?.lines.find((y) => String(y.product) === l.product); return (
              <li key={l.product} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-5 py-3 text-sm sm:grid-cols-[1fr_5.5rem_9rem_auto]"><div><p className="font-medium text-title">{x?.name ?? "در حال خواندن…"}</p>{x && <p className="text-xs text-muted"><Ltr>{x.sku}</Ltr>{(!x.supply || x.supply === "stock") && `، موجودی ${formatNumber(x.available_quantity)}`}{x.unit_price && `، ${money(x.unit_price)}`}</p>}{x?.problem && <p className="text-xs text-bad">{toFa(x.problem)}</p>}</div>
                <Button variant="ghost" size="iconSm" className="sm:order-last" aria-label={`حذف ${x?.name ?? ""}`} onClick={() => setLines(lines.filter((y) => y !== l))}><Trash2 /></Button><NumberInput aria-label={`تعداد ${x?.name ?? ""}`} value={l.quantity} onChange={(quantity) => setLines(lines.map((y) => (y === l ? { ...l, quantity } : y)))} className="h-10 text-center" /><span className="nums text-end">{money(x?.line_total)}</span></li>); })}</ul>}
          </Card>
        </div>
        <Card title="جمع سفارش">
          <dl className="nums grid gap-2 text-sm">{q && ([["جمع کالا", q.subtotal], ["تخفیف", q.discount], ["مالیات", q.tax], ["هزینهٔ حمل", q.shipping]] as const).filter(([k, v]) => k === "جمع کالا" || Number(v)).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{money(v)}</dd></div>)}<div className="flex justify-between border-t pt-3 text-base font-bold text-title"><dt>مبلغ نهایی</dt><dd>{money(q?.total ?? 0)}</dd></div></dl>
          <div className="mt-5 grid gap-4"><Field label="روش پرداخت" required hint={buyer && !onCredit ? "این مشتری نقدی است." : undefined}>{(p) => <Select {...p} value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">نقدی یا واریز</option>{onCredit && <option value="credit">اعتباری</option>}</Select>}</Field><Field label="نشانی تحویل" hint="خالی بماند، نشانی مشتری ثبت می‌شود.">{(p) => <Input {...p} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field><Field label="توضیح">{(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
            <Button size="lg" disabled={!q?.can_order || quote.isFetching} loading={save.isPending} onClick={() => save.mutate(false)}>ثبت سفارش</Button><Button variant="ghost" size="sm" disabled={!items.length || !customer || save.isPending} onClick={() => save.mutate(true)}>ذخیره به‌عنوان پیش‌نویس</Button></div>
        </Card>
      </div>
    </>
  );
}
