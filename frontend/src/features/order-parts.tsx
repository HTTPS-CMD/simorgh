"use client";
import { Check, FileText } from "lucide-react";
import Link from "next/link";
import { Card, Empty, Ltr, Status } from "@/components/ui/display";
import type { OrderEvent, OrderInvoice, PortalOrder, StaffOrder } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatNumber, toFa } from "@/lib/format";
import { useMoney } from "@/lib/session";

export const ORDER_STATUS = [["draft", "پیش‌نویس"], ["pending_review", "در انتظار بررسی فروش"], ["approved", "تأییدشده"], ["awaiting_payment", "در انتظار پرداخت"], ["preparing", "در حال آماده‌سازی"], ["ready", "آمادهٔ ارسال"], ["shipped", "ارسال‌شده"], ["delivered", "تحویل‌شده"], ["rejected", "ردشده"], ["cancelled", "لغوشده"]] as const;
export const PAYMENT_STATUS = [["unpaid", "پرداخت‌نشده"], ["pending_verification", "در انتظار تأیید مالی"], ["partially_paid", "پرداخت ناقص"], ["paid", "پرداخت‌شده"], ["credit", "پرداخت اعتباری"], ["refunded", "بازگشت وجه"]] as const;

type AnyOrder = PortalOrder | StaffOrder;
const STEPS: [string, string][] = [["pending_review", "ثبت سفارش"], ["approved", "تأیید فروش"], ["preparing", "آماده‌سازی"], ["shipped", "ارسال"], ["delivered", "تحویل"]];
const RANK: Record<string, number> = { draft: -1, pending_review: 0, approved: 1, awaiting_payment: 1, preparing: 2, ready: 2, shipped: 3, delivered: 4 };

export function OrderProgress({ order }: { order: AnyOrder }) {
  const status = order.status ?? "draft", rank = RANK[status];
  if (rank === undefined) return <p className="rounded-xl bg-bad-soft px-5 py-4 text-sm text-bad">{order.status_display}{order.reject_reason && `: ${order.reject_reason}`}</p>;
  const dates = [order.submitted_at, order.approved_at, null, order.shipped_at, order.delivered_at];
  return (
    <ol className="grid grid-cols-5 rounded-xl border bg-white px-2 py-5">
      {STEPS.map(([key, label], i) => {
        const done = i < rank || status === "delivered", now = i === rank && !done;
        return (
          <li key={key} aria-current={now ? "step" : undefined} className="relative flex flex-col items-center gap-1.5 px-1 text-center text-xs">
            {i > 0 && <span className={cn("absolute end-1/2 top-3.5 h-0.5 w-full", i <= rank ? "bg-navy" : "bg-line")} aria-hidden />}
            <span className={cn("nums relative grid size-7 place-items-center rounded-full border-2 bg-white text-xs font-bold", done ? "border-navy bg-navy text-white" : now ? "border-orange text-navy" : "border-line text-muted")}>{done ? <Check className="size-3.5" aria-label="انجام شد" /> : toFa(i + 1)}</span>
            <span className={cn(done || now ? "font-medium text-navy" : "text-muted")}>{label}</span>
            {dates[i] && <span className="hidden text-muted sm:block">{formatDate(dates[i])}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function OrderItems({ order, stock }: { order: AnyOrder; stock?: Record<string, number> }) {
  const { money, unitLabel } = useMoney();
  const totals: [string, string | undefined, boolean?][] = [["جمع کالا", order.subtotal], ["تخفیف", order.discount_total], [`مالیات (${formatNumber(order.tax_rate)}٪)`, order.tax_total], ["هزینهٔ حمل", order.shipping_cost], ["برگشت از فروش", order.returned_total]];
  return (
    <Card title={`کالاها (${toFa(order.items.length)} قلم)`} action={<span className="text-xs text-muted">مبلغ‌ها به {unitLabel}</span>} flush>
      <ul className="divide-y">
        {order.items.map((i) => {
          const available = stock?.[String(i.product)], short = available !== undefined && ["draft", "pending_review"].includes(order.status ?? "") && available < i.quantity;
          return (
            <li key={i.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 px-5 py-3.5 text-sm">
              <div className="min-w-0"><p className="font-medium text-navy">{i.name}</p><p className="text-xs text-muted"><Ltr>{i.sku}</Ltr>، {i.brand_name}{i.campaign_title && `، ${i.campaign_title}`}</p>
                {available !== undefined && ["draft", "pending_review"].includes(order.status ?? "") && <p className={cn("text-xs", short ? "font-medium text-bad" : "text-ok")}>موجودی قابل فروش: {formatNumber(available)}{short && "، کمتر از سفارش"}</p>}
                {(i.returned_quantity ?? 0) > 0 && <p className="text-xs text-bad">برگشتی: {toFa(i.returned_quantity!)} {i.unit}</p>}</div>
              <div className="nums ms-auto text-end"><p className="font-medium text-navy">{money(i.line_total, false)}</p><p className="text-xs text-muted">{formatNumber(i.quantity)} {i.unit} × {money(i.unit_price, false)}{Number(i.unit_discount) > 0 && <s className="ms-1.5">{money(i.list_price, false)}</s>}</p></div>
            </li>
          );
        })}
      </ul>
      <dl className="nums ms-auto grid gap-1.5 border-t bg-page/60 px-5 py-4 text-sm sm:max-w-none">
        {totals.filter(([, v]) => v && Number(v) !== 0).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{money(v, false)}</dd></div>)}
        <div className="mt-1 flex justify-between border-t pt-2 text-base font-bold text-navy"><dt>مبلغ نهایی</dt><dd>{money(order.total)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">پرداخت‌شده</dt><dd>{money(order.paid_amount, false)}</dd></div>
        {Number(order.amount_due) > 0 && <div className="flex justify-between font-medium text-wait"><dt>مانده</dt><dd>{money(order.amount_due)}</dd></div>}
      </dl>
    </Card>
  );
}

const EVENTS: Record<string, string> = { created: "ثبت سفارش", submitted: "ارسال برای بررسی", payment: "پرداخت", changed: "تغییر سفارش" };
export function OrderHistory({ events }: { events: OrderEvent[] }) {
  return (
    <Card title="تاریخچه">
      <ol className="grid gap-4 text-sm">
        {[...events].reverse().map((e) => <li key={e.id} className="relative border-s-2 border-line ps-4"><p className="font-medium text-navy">{e.from_status !== e.to_status || !e.note ? (e.to_status_display || EVENTS[e.event]) : e.note}</p>{e.note && e.from_status !== e.to_status && <p>{toFa(e.note)}</p>}<p className="text-xs text-muted">{formatDateTime(e.created_at)}{e.user_name && `، ${e.user_name}`}</p></li>)}
      </ol>
    </Card>
  );
}

export function OrderDocuments({ invoices, base }: { invoices: OrderInvoice[]; base: string }) {
  const { money } = useMoney();
  return (
    <Card title="اسناد" flush>
      {invoices.length === 0 ? <Empty title="هنوز سندی صادر نشده است" icon={FileText} /> : <ul className="divide-y">{invoices.map((d) => <li key={d.id}><Link href={`${base}/${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span><span className="block font-medium text-navy">{d.type_display}</span><Ltr className="text-xs text-muted">{d.number}</Ltr></span><span className="nums text-end">{money(d.total)}<span className="block text-xs text-muted">{d.status === "superseded" ? "جایگزین شده" : formatDate(d.issued_on)}</span></span></Link></li>)}</ul>}
    </Card>
  );
}
export const PaymentBadges = ({ order }: { order: { status?: string; status_display: string; payment_status?: string; payment_status_display: string } }) => <><Status value={order.status} label={order.status_display} /><Status value={order.payment_status} label={order.payment_status_display} /></>;
