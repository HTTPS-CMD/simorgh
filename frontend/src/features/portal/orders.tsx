"use client";
import { useQuery } from "@tanstack/react-query";
import { FilePen, Truck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, Details, ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { PortalOrder, Schema } from "@/lib/api/types";
import { formatDate, formatDateTime, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { ORDER_STATUS, OrderDocuments, OrderHistory, OrderItems, OrderProgress, PAYMENT_STATUS, PaymentBadges } from "../order-parts";
import { PaymentDialog } from "./payments";

export function PortalOrders() {
  const { money } = useMoney();
  const columns: Column<Schema["OrderList"]>[] = [
    { key: "number", header: "شماره", primary: true, cell: (o) => <Ltr>{o.number}</Ltr> }, { key: "date", header: "تاریخ", sort: "created_at", cell: (o) => formatDate(o.created_at) },
    { key: "status", header: "وضعیت", cell: (o) => <Status value={o.status} label={o.status_display} /> }, { key: "pay", header: "پرداخت", cell: (o) => <Status value={o.payment_status} label={o.payment_status_display} /> },
    { key: "count", header: "اقلام", cell: (o) => toFa(o.item_count), hideOnMobile: true }, { key: "total", header: "مبلغ", sort: "total", end: true, cell: (o) => money(o.total) },
  ];
  return (
    <><PageHeader title="سفارش‌ها"><Button asChild><Link href="/portal/quick-order">سفارش جدید</Link></Button></PageHeader>
      <DataTable endpoint="portal/orders/" columns={columns} href={(o) => `/portal/orders/${o.id}`} search="شماره سفارش یا کالا" empty="هنوز سفارشی ثبت نکرده‌اید" emptyHint={<Link href="/portal/catalog" className="text-title underline">کاتالوگ را ببینید</Link>}
        filters={[{ name: "status", label: "وضعیت", type: "select", options: ORDER_STATUS }, { name: "payment_status", label: "پرداخت", type: "select", options: PAYMENT_STATUS }, { name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }]} /></>
  );
}

const EDITABLE = ["pending_review", "approved", "awaiting_payment", "preparing"];
function ChangeDialog({ order, onClose }: { order: PortalOrder; onClose: () => void }) {
  const options = order.items.map((i) => [String(i.product), `${i.name} (${toFa(i.quantity)} ${i.unit})`] as const);
  const kinds = [["change_quantity", "تغییر تعداد"], ["add_item", "افزودن کالا"], ...(order.items.length > 1 ? [["remove_item", "حذف کالا"]] : [])] as [string, string][];
  const fields: FormField[] = [
    { name: "kind", label: "نوع تغییر", type: "select", required: true, options: kinds },
    { name: "product", label: "کالا", type: "select", required: true, options, showIf: (v) => v.kind === "change_quantity" || v.kind === "remove_item" },
    { name: "added", label: "کالای جدید", type: "remote", required: true, source: { path: "portal/products/", label: (p) => String(p.name), note: (p) => String(p.sku) }, showIf: (v) => v.kind === "add_item" },
    { name: "quantity", label: "تعداد جدید", type: "number", required: true, min: 1, showIf: (v) => v.kind !== "remove_item" }, { name: "reason", label: "توضیح", type: "textarea" },
  ];
  return <FormDialog open onClose={onClose} size="sm" columns={1} title="درخواست تغییر سفارش" description="کارشناس فروش درخواست را بررسی می‌کند. تا آن زمان سفارش بدون تغییر می‌ماند." submitLabel="ثبت درخواست" success="درخواست تغییر ثبت شد." path={`portal/orders/${order.id}/change-requests/`} fields={fields}
    transform={(v) => ({ kind: v.kind, reason: v.reason ?? "", items: [{ product: v.added ?? Number(v.product), ...(v.kind === "remove_item" ? {} : { quantity: v.quantity }) }] })} />;
}

export function PortalOrderPage() {
  const { id } = useParams<{ id: string }>();
  const { money } = useMoney();
  const { can } = useSession();
  const [dialog, setDialog] = useState<"pay" | "change" | null>(null);
  const { data: order, error, refetch } = useQuery({ queryKey: ["portal-order", id], queryFn: () => api<PortalOrder>(`portal/orders/${id}/`) });
  const act = useAction(({ path, body }: { path: string; body?: unknown }) => api(`portal/orders/${id}/${path}/`, { method: "POST", body }), { success: "انجام شد." });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!order) return <PageSkeleton />;
  const status = order.status ?? "", pendingChange = order.change_requests.some((c) => c.status === "pending"), editable = EDITABLE.includes(status) && !order.invoiced_at && !pendingChange;
  const payable = Number(order.amount_due) > 0 && ["awaiting_payment", "preparing", "ready", "shipped", "delivered"].includes(status) && order.payment_status !== "pending_verification";
  return (
    <>
      <PageHeader crumbs={[{ label: "سفارش‌ها", href: "/portal/orders" }, { label: toFa(order.number) }]} title={<><Ltr>{order.number}</Ltr><PaymentBadges order={order} /></>} description={`ثبت در ${formatDateTime(order.created_at)}`}>
        {status === "draft" && <Button loading={act.isPending} onClick={() => act.mutate({ path: "submit" })}>ارسال برای بررسی</Button>}
        {payable && can("portal.payments") && <Button asChild><Link href={`/portal/pay/${id}`}>پرداخت سفارش</Link></Button>}
        {payable && can("portal.payments") && <Button variant="outline" onClick={() => setDialog("pay")}>ثبت واریز بانکی</Button>}
        {status === "awaiting_payment" && can("portal.finance") && <ConfirmButton variant="outline" title="استفاده از اعتبار" description={`${money(order.amount_due)} از اعتبار شما برای این سفارش استفاده می‌شود.`} confirmLabel="خرید اعتباری" onConfirm={() => act.mutateAsync({ path: "use-credit" })}>خرید اعتباری</ConfirmButton>}
        {editable && <Button variant="outline" onClick={() => setDialog("change")}><FilePen />درخواست تغییر</Button>}
        {["draft", "pending_review"].includes(status) && <ConfirmButton variant="dangerOutline" title="لغو سفارش" description="سفارش لغو می‌شود و قابل بازگشت نیست." reason="optional" confirmLabel="لغو سفارش" danger onConfirm={(note) => act.mutateAsync({ path: "cancel", body: { note } })}>لغو سفارش</ConfirmButton>}
        {editable && status !== "pending_review" && <ConfirmButton variant="dangerOutline" title="درخواست لغو سفارش" description="سفارش تأیید شده است و لغو آن به موافقت واحد فروش نیاز دارد." reason="required" reasonLabel="دلیل لغو" confirmLabel="ثبت درخواست لغو" danger onConfirm={(reason) => act.mutateAsync({ path: "change-requests", body: { kind: "cancel", reason } })}>درخواست لغو</ConfirmButton>}
      </PageHeader>
      <div className="grid gap-4">
        {status !== "draft" && <OrderProgress order={order} />}
        {pendingChange && <p className="rounded-xl bg-wait-soft px-5 py-3 text-sm text-wait">یک درخواست تغییر در انتظار بررسی فروش است.</p>}
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="grid gap-4">
            <OrderItems order={order} />
            {order.change_requests.length > 0 && <Card title="درخواست‌های تغییر" flush><ul className="divide-y">{order.change_requests.map((c) => <li key={c.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm"><span><span className="font-medium text-title">{c.kind_display}</span>{c.reason && `، ${c.reason}`}{c.response && <span className="block text-muted">پاسخ: {c.response}</span>}</span><Status value={c.status} label={c.status_display} /></li>)}</ul></Card>}
          </div>
          <div className="grid gap-4">
            <Card title="ارسال"><Details className="sm:grid-cols-1" items={[["نشانی تحویل", order.shipping_address], ["شرکت حمل", order.carrier], ["کد رهگیری", order.tracking_code && <span className="inline-flex items-center gap-1.5"><Truck className="size-4" aria-hidden /><Ltr>{order.tracking_code}</Ltr></span>], ["تحویل‌گیرنده", order.receiver_name], ["روش پرداخت", order.payment_method_display], ["توضیح شما", order.customer_note]].filter(([, v]) => v) as [string, React.ReactNode][]} /></Card>
            <OrderDocuments invoices={order.invoices} base="/portal/invoices" />
            <OrderHistory events={order.history} />
          </div>
        </div>
      </div>
      {dialog === "change" && <ChangeDialog order={order} onClose={() => setDialog(null)} />}
      {dialog === "pay" && <PaymentDialog order={order} onClose={() => setDialog(null)} />}
    </>
  );
}
