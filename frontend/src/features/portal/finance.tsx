"use client";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormDialog } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { order } from "@/components/motion/order";
import { SPRING } from "@/components/motion/presets";
import { Button } from "@/components/ui/button";
import { Card, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { CampaignCard, FinanceSummary, InvoiceDetail, Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatNumber, toFa } from "@/lib/format";
import { useMoney } from "@/lib/session";
import { InvoiceActions, InvoiceView } from "../invoice-view";

export const useFinance = (enabled = true) => useQuery({ queryKey: ["portal-finance"], queryFn: () => api<FinanceSummary>("portal/finance/"), enabled });

export function CreditMeter({ finance }: { finance: FinanceSummary }) {
  const { money } = useMoney();
  const limit = Number(finance.credit_limit), used = Number(finance.used_credit), share = limit ? Math.min(100, Math.max(0, (used / limit) * 100)) : 0;
  if (!limit) return <p className="text-sm text-muted">برای شما سقف اعتبار تعیین نشده است و خریدها نقدی ثبت می‌شود. <Link href="/portal/credit" className="text-title underline underline-offset-4">درخواست اعتبار</Link></p>;
  return (
    <div>
      <div className="flex justify-between text-sm"><span>مصرف‌شده: <strong className="nums text-title">{money(finance.used_credit)}</strong></span><span className="nums text-muted">{formatNumber(share.toFixed(0))}٪</span></div>
      <div role="meter" aria-label="اعتبار مصرف‌شده" aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} className="my-2 h-2.5 overflow-hidden rounded-full bg-navy/10"><motion.div initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={SPRING.soft} className={cn("h-full rounded-full", share > 90 ? "bg-bad" : "bg-navy")} /></div>
      <div className="flex justify-between text-sm text-muted"><span>سقف: {money(finance.credit_limit)}</span><span>باقی‌مانده: {money(finance.available_credit)}</span></div>
    </div>
  );
}

export function PortalFinance() {
  const { money } = useMoney();
  const { data: f, error, refetch } = useFinance();
  const columns: Column<Schema["Transaction"]>[] = [
    { key: "date", header: "تاریخ", cell: (t) => formatDate(t.date) }, { key: "description", header: "شرح", primary: true, cell: (t) => toFa(t.description) }, { key: "reference", header: "سند", cell: (t) => <Ltr>{t.reference}</Ltr>, hideOnMobile: true },
    { key: "debit", header: "بدهکار", end: true, cell: (t) => (Number(t.debit) ? money(t.debit, false) : "-") }, { key: "credit", header: "بستانکار", end: true, cell: (t) => (Number(t.credit) ? money(t.credit, false) : "-") }, { key: "balance", header: "مانده", end: true, cell: (t) => money(t.balance_after, false) },
  ];
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!f) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="داشبورد مالی"><Button asChild variant="outline"><Link href="/portal/credit">درخواست اعتبار</Link></Button><Button asChild><Link href="/portal/payments?new=1">ثبت واریزی</Link></Button></PageHeader>
      <StatGrid className="mb-4"><Stat label={Number(f.balance) < 0 ? "طلب شما از شرکت" : "بدهی شما"} value={money(String(f.balance).replace("-", ""))} tone={Number(f.balance) > 0 ? "wait" : undefined} /><Stat label="جمع خرید" value={money(f.total_debit)} /><Stat label="جمع پرداخت و بستانکاری" value={money(f.total_credit)} /><Stat label="چک‌های وصول‌نشده" value={money(f.outstanding_checks)} href="/portal/checks" /></StatGrid>
      <Card title="اعتبار خرید" className="mb-6"><CreditMeter finance={f} />{Number(f.open_orders) > 0 && <p className="mt-3 text-sm text-muted">{money(f.open_orders)} از اعتبار برای سفارش‌های تأییدشدهٔ فاکتورنشده نگه داشته شده است.</p>}</Card>
      <h2 className="mb-3 text-lg">صورتحساب</h2>
      <DataTable endpoint="portal/transactions/" columns={columns} search="شرح یا شماره سند" empty="گردشی ثبت نشده است" filters={[{ name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }]} />
    </>
  );
}

export const DOCUMENT_TYPES = [["proforma", "پیش‌فاکتور"], ["sales", "فاکتور فروش"], ["receipt", "رسید پرداخت"], ["credit_note", "اعتبارنامه"], ["return", "برگشت از فروش"]] as const;
export function PortalInvoices() {
  const { money } = useMoney();
  const columns: Column<Schema["Invoice"]>[] = [
    { key: "number", header: "شماره", primary: true, cell: (d) => <Ltr>{d.number}</Ltr> }, { key: "type", header: "نوع", cell: (d) => d.document_type_display }, { key: "date", header: "تاریخ", sort: "issued_on", cell: (d) => formatDate(d.issued_on) },
    { key: "order", header: "سفارش", cell: (d) => <Ltr>{d.order_number}</Ltr>, hideOnMobile: true }, { key: "status", header: "وضعیت", cell: (d) => <Status value={d.status === "superseded" ? "superseded" : d.status} label={d.status_display} /> }, { key: "total", header: "مبلغ", sort: "total", end: true, cell: (d) => money(d.total) },
  ];
  return <><PageHeader title="فاکتورها و اسناد" /><DataTable endpoint="portal/invoices/" columns={columns} href={(d) => `/portal/invoices/${d.id}`} search="شماره سند یا سفارش" empty="سندی صادر نشده است" filters={[{ name: "document_type", label: "نوع سند", type: "select", options: DOCUMENT_TYPES }, { name: "issued_on__gte", label: "از تاریخ", type: "date" }, { name: "issued_on__lte", label: "تا تاریخ", type: "date" }]} /></>;
}
export function PortalInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error } = useQuery({ queryKey: ["portal-invoice", id], queryFn: () => api<InvoiceDetail>(`portal/invoices/${id}/`) });
  if (error) return <ErrorState error={error} />;
  if (!data) return <PageSkeleton />;
  return <><PageHeader title={data.document_type_display} crumbs={[{ label: "فاکتورها", href: "/portal/invoices" }, { label: toFa(data.number) }]}><InvoiceActions pdfPath={`portal/invoices/${id}/pdf/`} /></PageHeader><InvoiceView doc={data} /></>;
}

export const CHECK_STATUS = [["received", "دریافت‌شده"], ["pending_verification", "در انتظار بررسی"], ["approved", "تأییدشده"], ["deposited", "واگذار به بانک"], ["cleared", "وصول‌شده"], ["bounced", "برگشت‌خورده"], ["rejected", "ردشده"], ["returned", "عودت‌داده‌شده"]] as const;
export function PortalChecks() {
  const { money } = useMoney();
  const columns: Column<Schema["PortalCheck"]>[] = [
    { key: "number", header: "شماره چک", primary: true, cell: (c) => <Ltr>{c.number}</Ltr> }, { key: "bank", header: "بانک", cell: (c) => [c.bank, c.branch].filter(Boolean).join("، ") }, { key: "due", header: "سررسید", sort: "due_date", cell: (c) => formatDate(c.due_date) },
    { key: "order", header: "سفارش", cell: (c) => (c.order_number ? <Ltr>{c.order_number}</Ltr> : "-") }, { key: "status", header: "وضعیت", cell: (c) => <Status value={c.status} label={c.status_display} /> }, { key: "amount", header: "مبلغ", sort: "amount", end: true, cell: (c) => money(c.amount) },
  ];
  return <><PageHeader title="چک‌ها" description="چک‌هایی که به شرکت داده‌اید و وضعیت وصول هرکدام." /><DataTable endpoint="portal/checks/" columns={columns} search="شماره چک یا بانک" empty="چکی ثبت نشده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: CHECK_STATUS }, { name: "due_date__gte", label: "سررسید از", type: "date" }, { name: "due_date__lte", label: "سررسید تا", type: "date" }]} /></>;
}

export function PortalCredit() {
  const { money } = useMoney();
  const [open, setOpen] = useState(false);
  const { data: f } = useFinance();
  const columns: Column<Schema["CreditRequest"]>[] = [
    { key: "date", header: "تاریخ", primary: true, cell: (r) => formatDate(r.created_at) }, { key: "requested", header: "سقف درخواستی", end: true, cell: (r) => money(r.requested_limit) }, { key: "approved", header: "سقف تأییدشده", end: true, cell: (r) => money(r.approved_limit) },
    { key: "status", header: "وضعیت", cell: (r) => <Status value={r.status} label={r.status_display} /> }, { key: "response", header: "پاسخ", cell: (r) => r.response || "-" },
  ];
  return <><PageHeader title="درخواست اعتبار"><Button onClick={() => setOpen(true)}>درخواست تازه</Button></PageHeader>{f && <Card className="mb-4"><CreditMeter finance={f} /></Card>}<DataTable endpoint="portal/credit-requests/" columns={columns} search={false} exportable={false} empty="درخواستی ثبت نکرده‌اید" />
    <FormDialog open={open} onClose={() => setOpen(false)} title="درخواست اعتبار" path="portal/credit-requests/" submitLabel="ثبت درخواست" success="درخواست اعتبار ثبت شد." fields={[{ name: "requested_limit", label: "سقف اعتبار درخواستی", type: "money", required: true, min: 1, hint: f ? `سقف فعلی: ${money(f.credit_limit)}` : undefined }, { name: "reason", label: "دلیل درخواست", type: "textarea", required: true }]} /></>;
}

export function campaignLink(c: CampaignCard) {
  return `/portal/products${c.scope === "categories" && c.categories.length === 1 ? `?category=${c.categories[0]}` : c.scope === "brands" && c.brands.length === 1 ? `?brand=${c.brands[0]}` : ""}`;
}
export function CampaignList({ campaigns }: { campaigns: CampaignCard[] }) {
  const { money } = useMoney();
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {campaigns.map((c, i) => (
        <li key={c.id} className="enter surface overflow-hidden" style={order(i)}>
          {c.image && <img src={c.image} alt="" className="aspect-[3/1] w-full object-cover" />}
          <div className="p-5"><h2 className="text-lg">{c.title}</h2>{c.description && <p className="mt-1 text-sm">{c.description}</p>}
            <ul className="mt-3 flex flex-wrap gap-2">{c.rules.map((r, n) => <li key={n} className="rounded-full bg-orange-soft px-3 py-1 text-sm font-medium text-title">{r.kind === "percent" ? `${formatNumber(r.value)}٪` : money(r.value)} تخفیف{r.min_quantity > 1 && ` از ${toFa(r.min_quantity)} عدد`}</li>)}</ul>
            <p className="mt-3 text-xs text-muted">{c.scope_labels.length ? `برای ${c.scope_labels.join("، ")}` : "برای همهٔ محصولات"}{Number(c.min_order_amount) > 0 && `، با سفارش حداقل ${money(c.min_order_amount)}`}{c.ends_at && `، تا ${formatDate(c.ends_at)}`}</p>
            <Button asChild variant="outline" size="sm" className="mt-4"><Link href={campaignLink(c)}>دیدن محصولات</Link></Button></div>
        </li>
      ))}
    </ul>
  );
}
export function PortalCampaigns() {
  const { data, error, refetch } = useQuery({ queryKey: ["portal-campaigns"], queryFn: () => api<CampaignCard[]>("portal/campaigns/") });
  return <><PageHeader title="جشنواره‌ها" description="تخفیف‌ها خودکار در سبد و سفارش اعمال می‌شوند." />{error ? <ErrorState error={error} retry={refetch} /> : !data ? <PageSkeleton /> : data.length ? <CampaignList campaigns={data} /> : <Card><Empty title="الان جشنواره‌ای برای شما فعال نیست" /></Card>}</>;
}
