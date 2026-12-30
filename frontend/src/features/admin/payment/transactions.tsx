"use client";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Badge, Details, ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { SOURCES } from "../sources";

type Item = Schema["PaymentTransaction"];
const STATES = [["pending", "در انتظار پرداخت"], ["awaiting_review", "در انتظار بررسی"], ["paid", "پرداخت‌شده"], ["failed", "ناموفق"], ["canceled", "لغوشده"], ["rejected", "ردشده"], ["expired", "منقضی‌شده"]] as const;
const METHODS = [["paystar", "پی‌استار"], ["card_to_card", "کارت به کارت"]] as const;

export function Transactions() {
  const { money } = useMoney();
  const [open, setOpen] = useState<number | null>(null);
  const columns: Column<Item>[] = [
    { key: "number", header: "شماره", primary: true, cell: (t) => <Ltr>{t.number}</Ltr> }, { key: "at", header: "زمان", sort: "created_at", cell: (t) => formatDateTime(t.created_at) },
    { key: "order", header: "سفارش", cell: (t) => <><Ltr>{t.order_number}</Ltr><span className="block text-xs text-muted">{t.customer_name}</span></> }, { key: "method", header: "روش", cell: (t) => t.method_display },
    { key: "track", header: "کد پیگیری", hideOnMobile: true, cell: (t) => (t.tracking_code ? <Ltr>{t.tracking_code}</Ltr> : "-") },
    { key: "status", header: "وضعیت", cell: (t) => <span className="inline-flex flex-wrap gap-1"><Status value={t.status} label={t.status_display} />{t.needs_attention && t.status === "pending" && <Badge tone="bad">نیاز به بررسی</Badge>}</span> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (t) => money(t.amount) },
  ];
  return (
    <>
      <PageHeader title="تراکنش‌ها" description="هر تلاش مشتری برای پرداخت سفارش، موفق یا ناموفق." />
      <DataTable endpoint="admin/transactions/" columns={columns} onRow={(t) => setOpen(t.id)} search="شماره، سفارش، مشتری یا کد پیگیری" empty="هنوز تراکنشی ثبت نشده است"
        filters={[{ name: "status", label: "وضعیت", type: "select", options: STATES }, { name: "method", label: "روش", type: "select", options: METHODS }, { name: "needs_attention", label: "نیاز به بررسی", type: "select", options: [["true", "دارد"], ["false", "ندارد"]] }, { name: "customer", label: "مشتری", type: "remote", source: SOURCES.customer }, { name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }]} />
      {open !== null && <Detail id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Detail({ id, onClose }: { id: number; onClose: () => void }) {
  const { money } = useMoney(), { can } = useSession();
  const { data: t, error } = useQuery({ queryKey: ["transaction", id], queryFn: () => api<Item>(`admin/transactions/${id}/`) });
  const act = useAction(({ path, note }: { path: string; note?: string }) => api(`admin/transactions/${id}/${path}/`, { method: "POST", body: note === undefined ? {} : { note } }), { success: "انجام شد." });
  const review = can("payments.approve"), raw = Object.entries((t?.raw_response ?? {}) as Record<string, Record<string, unknown>>);
  const code = (v?: string | null) => v && <Ltr className="break-all">{v}</Ltr>;
  return (
    <Dialog open onOpenChange={onClose} size="lg" light title="جزئیات تراکنش">
      {error ? <ErrorState error={error} /> : !t ? <PageSkeleton /> : <>
        {t.message && <p className="mb-5 rounded-xl bg-wait-soft px-4 py-3 text-sm text-wait">{t.message}</p>}
        <div className={t.receipt_url ? "grid gap-6 lg:grid-cols-[1fr_16rem]" : ""}>
          <Details className="content-start" items={([["مبلغ", <span key="a" className="font-bold">{money(t.amount)}</span>], ["وضعیت", <Status key="s" value={t.status} label={t.status_display} />], ["سفارش", <Link key="o" className="underline" href={`/admin/orders/${t.order}`}><Ltr>{t.order_number}</Ltr></Link>], ["مشتری", <Link key="c" className="underline" href={`/admin/customers/${t.customer}`}>{t.customer_name}</Link>],
            ["روش", t.method_display], ["شماره", code(t.number)], ["کد پیگیری", code(t.tracking_code)], ["کارت پرداخت‌کننده", code(t.masked_card)], ["زمان اعلام‌شدهٔ واریز", t.payer_paid_at && formatDateTime(t.payer_paid_at)], ["مرجع درگاه", code(t.gateway_ref)], ["شناسهٔ سفارش در درگاه", code(t.gateway_order_id)], ["محل سرور", t.server_location_display],
            ["شروع", formatDateTime(t.created_at)], ["پرداخت", t.paid_at && formatDateTime(t.paid_at)], ["بررسی‌کننده", t.reviewed_by_name], ["زمان بررسی", t.reviewed_at && formatDateTime(t.reviewed_at)], ["سند دریافت", code(t.payment_number)]] as [string, React.ReactNode][]).filter(([, v]) => v)} />
          {t.receipt_url && <a href={t.receipt_url} target="_blank" rel="noreferrer" className="block h-fit overflow-hidden rounded-xl border border-line bg-page text-center text-sm text-title hover:underline">{t.receipt_type?.startsWith("image/") && <img src={t.receipt_url} alt="رسید واریز مشتری" className="max-h-80 w-full object-contain" />}<span className="block px-3 py-2.5">باز کردن رسید</span></a>}
        </div>
        {raw.length > 0 && <details className="mt-6 rounded-xl border border-line"><summary className="min-h-11 px-4 py-2.5 text-sm font-medium text-title">پاسخ درگاه</summary><div className="grid gap-4 border-t border-line p-4">{raw.map(([step, values]) => <div key={step}><p className="mb-1 text-xs font-bold text-muted" dir="ltr">{step}</p><dl dir="ltr" className="grid grid-cols-[auto_1fr] gap-x-4 text-left text-xs">{Object.entries(values).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-all">{String(v)}</dd></div>)}</dl></div>)}</div></details>}
        {review && (t.status === "awaiting_review" || (t.status === "pending" && t.method === "paystar")) && <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">
          {t.status === "awaiting_review" ? <>
            <ConfirmButton title="تأیید پرداخت" description={`${money(t.amount)} برای سفارش ${t.order_number} ثبت می‌شود. پیش از تأیید، واریز را در حساب بانکی ببینید.`} reason="optional" confirmLabel="تأیید پرداخت" onConfirm={(note) => act.mutateAsync({ path: "approve", note })}>تأیید</ConfirmButton>
            <ConfirmButton variant="dangerOutline" title="رد رسید" description="دلیل به مشتری نشان داده می‌شود." reason="required" reasonLabel="دلیل رد" confirmLabel="رد رسید" danger onConfirm={(note) => act.mutateAsync({ path: "reject", note })}>رد</ConfirmButton></>
            : <><Button loading={act.isPending} onClick={() => act.mutate({ path: "check" })}><RefreshCw />استعلام از پی‌استار</Button>
              {!t.is_verified && <ConfirmButton variant="dangerOutline" title="بستن تراکنش" description="فقط وقتی ببندید که پنل پی‌استار این پرداخت را ناموفق نشان می‌دهد." reason="required" reasonLabel="دلیل" confirmLabel="بستن تراکنش" danger onConfirm={(note) => act.mutateAsync({ path: "close", note })}>بستن به‌عنوان ناموفق</ConfirmButton>}</>}
        </div>}</>}
    </Dialog>
  );
}
