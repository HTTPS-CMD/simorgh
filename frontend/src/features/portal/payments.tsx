"use client";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, Ltr, PageHeader, Status } from "@/components/ui/display";
import { Dialog } from "@/components/ui/overlay";
import { Details } from "@/components/ui/display";
import { api, newKey } from "@/lib/api/client";
import type { PortalOrder, Schema } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { todayIso } from "@/lib/jalali";
import { useMoney } from "@/lib/session";

type Deposit = { id: number; title: string; bank_name: string; holder_name: string; account_number: string; iban: string; card_number: string };
const useDepositAccounts = () => useQuery({ queryKey: ["deposit-accounts"], queryFn: () => api<Deposit[]>("portal/deposit-accounts/") });
export const PAYMENT_STATE = [["pending", "در انتظار تأیید"], ["approved", "تأییدشده"], ["rejected", "ردشده"], ["reversed", "برگشت‌خورده"]] as const;

export function PaymentDialog({ order, onClose }: { order?: PortalOrder; onClose: () => void }) {
  const { data: accounts } = useDepositAccounts();
  const { money } = useMoney();
  const [key] = useState(newKey);
  const needsBank = (v: Record<string, unknown>) => v.method === "card" || v.method === "bank";
  const fields: FormField[] = [
    { name: "method", label: "روش پرداخت", type: "select", required: true, options: order ? [["bank", "واریز بانکی"]] : [["bank", "واریز بانکی"], ["card", "کارت به کارت"]] },
    { name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }, { name: "paid_on", label: "تاریخ پرداخت", type: "date", required: true },
    ...(order ? [] : [{ name: "order", label: "بابت سفارش", type: "remote", source: { path: "portal/orders/", label: (o) => String(o.number), note: (o) => `${o.status_display}، ${money(String(o.total))}` }, hint: "اگر خالی باشد به حساب کلی شما می‌نشیند." } as FormField]),
    { name: "bank_account", label: "حساب مقصد", type: "select", required: true, options: (accounts ?? []).map((a) => [String(a.id), `${a.title}، ${a.bank_name}`] as const), showIf: needsBank },
    { name: "tracking_number", label: "شماره پیگیری", required: true, ltr: true, showIf: needsBank },
    { name: "receipt", label: "تصویر رسید", type: "file", hint: "تصویر رسید، بررسی مالی را سریع‌تر می‌کند.", wide: true }, { name: "description", label: "توضیح", type: "textarea" },
  ];
  return <FormDialog open onClose={onClose} title={order ? "ثبت پرداخت سفارش" : "ثبت واریزی"} description="بعد از تأیید واحد مالی، مبلغ در حساب شما ثبت می‌شود." path="portal/payments/" submitLabel="ثبت پرداخت" success="پرداخت ثبت شد و در انتظار تأیید مالی است." idempotencyKey={key} multipart
    fields={fields} initial={{ method: "bank", amount: order?.amount_due, paid_on: todayIso() }} key={accounts ? "ready" : "wait"} extra={order ? { order: order.id } : undefined} />;
}

export function PortalPayments() {
  const { money } = useMoney();
  const { data: accounts } = useDepositAccounts();
  const [open, setOpen] = useState(useSearchParams().get("new") === "1");
  const [detail, setDetail] = useState<Schema["PortalPayment"] | null>(null);
  const columns: Column<Schema["PortalPayment"]>[] = [
    { key: "number", header: "شماره", primary: true, cell: (p) => <Ltr>{p.number}</Ltr> }, { key: "date", header: "تاریخ پرداخت", sort: "paid_on", cell: (p) => formatDate(p.paid_on) }, { key: "method", header: "روش", cell: (p) => p.method_display },
    { key: "order", header: "سفارش", cell: (p) => (p.order_number ? <Ltr>{p.order_number}</Ltr> : "-") }, { key: "status", header: "وضعیت", cell: (p) => <Status value={p.status} label={p.status_display} /> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (p) => money(p.amount) },
  ];
  const copy = async (text: string) => { await navigator.clipboard.writeText(text.replace(/[^\dA-Za-z]/g, "")); toast.success("کپی شد."); };
  return (
    <>
      <PageHeader title="پرداخت‌ها"><Button onClick={() => setOpen(true)}>ثبت واریزی</Button></PageHeader>
      {accounts && accounts.length > 0 && <Card title="حساب‌های شرکت برای واریز" className="mb-4"><ul className="grid gap-4 sm:grid-cols-2">{accounts.map((a) => <li key={a.id} className="border-s-2 border-orange ps-4 text-sm"><p className="font-medium text-title">{a.bank_name}، {a.title}</p><p className="text-muted">به نام {a.holder_name}</p>{([["کارت", a.card_number], ["حساب", a.account_number], ["شبا", a.iban]] as const).filter(([, v]) => v).map(([k, v]) => <p key={k} className="flex items-center gap-2">{k}: <Ltr>{v}</Ltr><Button variant="ghost" size="iconSm" aria-label={`کپی شماره ${k}`} onClick={() => copy(v)}><Copy /></Button></p>)}</li>)}</ul></Card>}
      <DataTable endpoint="portal/payments/" columns={columns} onRow={setDetail} search="شماره پرداخت یا پیگیری" empty="پرداختی ثبت نشده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: PAYMENT_STATE }, { name: "paid_on__gte", label: "از تاریخ", type: "date" }, { name: "paid_on__lte", label: "تا تاریخ", type: "date" }]} />
      {open && <PaymentDialog onClose={() => setOpen(false)} />}
      {detail && <Dialog open onOpenChange={() => setDetail(null)} title={`پرداخت ${detail.number}`}><Details items={[["مبلغ", money(detail.amount)], ["وضعیت", <Status key="s" value={detail.status} label={detail.status_display} />], ["روش", detail.method_display], ["تاریخ پرداخت", formatDate(detail.paid_on)], ["حساب مقصد", detail.bank_account_title], ["شماره پیگیری", <Ltr key="t">{detail.tracking_number}</Ltr>], ["سفارش", detail.order_number], ["بررسی مالی", formatDateTime(detail.reviewed_at)], ["پاسخ مالی", detail.review_note], ["توضیح", detail.description]]} />
        <div className="mt-5 flex gap-2">{detail.receipt_url && <Button asChild variant="outline"><a href={detail.receipt_url} target="_blank" rel="noreferrer">تصویر رسید بانکی</a></Button>}{detail.receipt_document && <Button asChild variant="outline"><a href={`/portal/invoices/${detail.receipt_document}`}>رسید شرکت</a></Button>}</div></Dialog>}
    </>
  );
}
