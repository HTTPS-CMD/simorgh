"use client";
import { useQuery } from "@tanstack/react-query";
import { Zap } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { CampaignCard, FinanceSummary, Page, PortalProduct } from "@/lib/api/types";
import { formatDate, toFa } from "@/lib/format";
import { useMoney, useSession } from "@/lib/session";
import { CampaignList, CreditMeter } from "./finance";

type Dashboard = {
  orders: { total: number; pending: number; awaiting_payment: number; in_progress: number; recent: { id: number; number: string; status: string; status_display: string; payment_status: string; payment_status_display: string; total: string; created_at: string }[] };
  payments: { id: number; number: string; amount: string; method_display: string; status: string; status_display: string; paid_on: string; receipt_url: string | null }[];
  finance?: FinanceSummary | null; checks?: { reviewing: number; outstanding: number; bounced: number; next: { id: number; number: string; bank: string; amount: string; due_date: string; status: string; status_display: string }[] } | null; campaigns: CampaignCard[];
};
const more = (href: string) => <Link href={href} className="text-sm font-medium text-navy underline-offset-4 hover:underline">همه</Link>;

function CheckSummary({ reviewing, outstanding, bounced }: { reviewing: number; outstanding: number; bounced: number }) {
  const parts = [[reviewing, "در انتظار تأیید مالی"], [outstanding, "تأییدشده و وصول‌نشده"], [bounced, "برگشتی"]] as const;
  const shown = parts.filter(([count]) => count > 0);
  if (!shown.length) return <p className="text-sm text-muted">چک بازی ندارید.</p>;
  return <p className="text-sm">{shown.map(([count, label], i) => <span key={label} className={label === "برگشتی" ? "text-bad" : undefined}>{i > 0 && "، "}{toFa(count)} چک {label}</span>)}</p>;
}

export function PortalDashboard() {
  const { user, can } = useSession();
  const { money } = useMoney();
  const technician = user?.customer?.customer_type === "technician";
  const { data: d, error, refetch } = useQuery({ queryKey: ["portal-dashboard"], queryFn: () => api<Dashboard>("portal/dashboard/") });
  const latest = useQuery({ queryKey: ["latest-prices"], queryFn: () => api<Page<PortalProduct>>("portal/products/", { params: { page_size: 6, in_stock: true } }), enabled: technician });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!d) return <PageSkeleton />;
  return (
    <>
      <PageHeader title={user?.customer?.business_name ?? "داشبورد"}><Button asChild variant="outline"><Link href="/portal/products">کاتالوگ</Link></Button><Button asChild><Link href="/portal/quick-order"><Zap />سفارش سریع</Link></Button></PageHeader>
      <div className="grid gap-4">
        <StatGrid>
          <Stat label="همهٔ سفارش‌ها" value={toFa(d.orders.total)} href="/portal/orders" /><Stat label="در انتظار بررسی" value={toFa(d.orders.pending)} href="/portal/orders?status=pending_review" tone={d.orders.pending ? "wait" : undefined} />
          <Stat label="در انتظار پرداخت شما" value={toFa(d.orders.awaiting_payment)} href="/portal/orders?status=awaiting_payment" tone={d.orders.awaiting_payment ? "wait" : undefined} /><Stat label="در حال آماده‌سازی و ارسال" value={toFa(d.orders.in_progress)} href="/portal/orders" />
        </StatGrid>
        {!technician && can("portal.finance") && d.finance && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="حساب و اعتبار" action={more("/portal/finance")}><p className="mb-4 text-sm">{Number(d.finance.balance) > 0 ? "بدهی شما" : "ماندهٔ حساب"}: <strong className="nums text-lg text-navy">{money(d.finance.debt)}</strong></p><CreditMeter finance={d.finance} /></Card>
            <Card title="چک‌ها" action={more("/portal/checks")}>{d.checks && <><CheckSummary {...d.checks} />{d.checks.next.length > 0 && <ul className="mt-3 divide-y">{d.checks.next.map((c) => <li key={c.id} className="flex items-start justify-between gap-3 py-2.5 text-sm"><span><Ltr>{c.number}</Ltr>، {c.bank}<span className="block text-xs text-muted">سررسید {formatDate(c.due_date)}</span></span><span className="grid justify-items-end gap-1"><span className="nums">{money(c.amount)}</span><Status value={c.status} label={c.status_display} /></span></li>)}</ul>}</>}</Card>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Card title="سفارش‌های اخیر" action={more("/portal/orders")} flush>{d.orders.recent.length ? <ul className="divide-y">{d.orders.recent.map((o) => <li key={o.id}><Link href={`/portal/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span><Ltr className="font-medium text-navy">{o.number}</Ltr><span className="block text-xs text-muted">{formatDate(o.created_at)}</span></span><span className="nums grid justify-items-end gap-1 whitespace-nowrap">{money(o.total)}<Status value={o.status} label={o.status_display} /></span></Link></li>)}</ul> : <Empty title="هنوز سفارشی ندارید" />}</Card>
          <Card title="پرداخت‌های اخیر" action={more("/portal/payments")} flush>{d.payments.length ? <ul className="divide-y">{d.payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span><Ltr className="font-medium text-navy">{p.number}</Ltr><span className="block text-xs text-muted">{p.method_display}، {formatDate(p.paid_on)}{p.receipt_url && <>، <a href={p.receipt_url} target="_blank" rel="noreferrer" className="underline">رسید بانکی</a></>}</span></span><span className="nums grid justify-items-end gap-1 whitespace-nowrap">{money(p.amount)}<Status value={p.status} label={p.status_display} /></span></li>)}</ul> : <Empty title="پرداختی ثبت نشده است" />}</Card>
        </div>
        {technician && latest.data && latest.data.results.length > 0 && <Card title="آخرین قیمت‌ها" action={more("/portal/products")} flush><ul className="divide-y">{latest.data.results.map((p) => <li key={p.id}><Link href={`/portal/products/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span><span className="font-medium text-navy">{p.name}</span><span className="block text-xs text-muted">{p.brand_name}، <Ltr>{p.sku}</Ltr></span></span><span className="nums">{p.price ? money(p.price.unit_price) : "-"}</span></Link></li>)}</ul></Card>}
        {d.campaigns.length > 0 && <section><h2 className="my-3 text-lg">{technician ? "تخفیف‌های فعال" : "جشنواره‌های فعال"}</h2><CampaignList campaigns={d.campaigns} /></section>}
      </div>
    </>
  );
}
