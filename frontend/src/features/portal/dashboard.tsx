"use client";
import { useQuery } from "@tanstack/react-query";
import { Zap } from "lucide-react";
import Link from "next/link";
import { order } from "@/components/motion/order";
import { SearchForm } from "@/components/site/header";
import { Button } from "@/components/ui/button";
import { Card, Empty, ErrorState, Ltr, PageSkeleton, Stat, StatGrid, Status } from "@/components/ui/display";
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
const more = (href: string) => <Link href={href} className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-title underline-offset-4 hover:underline">همه</Link>;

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
      <title>داشبورد | ایرانیان پارت سیمرغ</title>
      <section className="enter relative isolate mb-4 overflow-hidden rounded-3xl bg-navy p-6 text-white sm:mb-5 sm:p-10">
        <span className="absolute inset-y-0 end-0 -z-10 hidden w-3/5 bg-[url(/images/racks.jpg)] bg-cover bg-center opacity-35 [mask-image:linear-gradient(to_left,transparent,#000_70%)] sm:block" aria-hidden />
        <h1 className="text-2xl text-white sm:text-4xl">{user?.customer?.business_name ?? "داشبورد"}</h1>
        <p className="mt-1 text-white/80">{d.orders.awaiting_payment ? `${toFa(d.orders.awaiting_payment)} سفارش منتظر پرداخت شماست.` : d.orders.in_progress ? `${toFa(d.orders.in_progress)} سفارش در حال آماده‌سازی یا ارسال است.` : "برای شروع، خودرو را انتخاب کنید یا کد قطعه را بزنید."}</p>
        <SearchForm label="جستجوی قطعه در کاتالوگ" target="/portal/products" className="mt-5 max-w-lg" />
        <div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link href="/portal/catalog">انتخاب خودرو</Link></Button><Button asChild variant="onDark"><Link href="/portal/quick-order"><Zap />سفارش سریع</Link></Button></div>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5">
        <StatGrid>
          {([["همهٔ سفارش‌ها", d.orders.total, "/portal/orders", undefined], ["در انتظار بررسی", d.orders.pending, "/portal/orders?status=pending_review", "wait"], ["در انتظار پرداخت شما", d.orders.awaiting_payment, "/portal/orders?status=awaiting_payment", "wait"], ["در حال آماده‌سازی و ارسال", d.orders.in_progress, "/portal/orders", undefined]] as const)
            .map(([label, value, href, tone], i) => <div key={label} className="enter" style={order(i)}><Stat label={label} value={<span className="text-2xl sm:text-3xl">{toFa(value)}</span>} href={href} tone={value ? tone : undefined} /></div>)}
        </StatGrid>
        {!technician && can("portal.finance") && d.finance && (
          <div className="enter grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-2" style={order(3)}>
            <Card title="حساب و اعتبار" action={more("/portal/finance")}><p className="mb-4 text-sm">{Number(d.finance.balance) > 0 ? "بدهی شما" : "ماندهٔ حساب"}: <strong className="nums text-lg text-title">{money(d.finance.debt)}</strong></p><CreditMeter finance={d.finance} /></Card>
            <Card title="چک‌ها" action={more("/portal/checks")}>{d.checks && <><CheckSummary {...d.checks} />{d.checks.next.length > 0 && <ul className="mt-3 divide-y">{d.checks.next.map((c) => <li key={c.id} className="flex items-start justify-between gap-3 py-2.5 text-sm"><span><Ltr>{c.number}</Ltr>، {c.bank}<span className="block text-xs text-muted">سررسید {formatDate(c.due_date)}</span></span><span className="grid justify-items-end gap-1"><span className="nums">{money(c.amount)}</span><Status value={c.status} label={c.status_display} /></span></li>)}</ul>}</>}</Card>
          </div>
        )}
        <div className="enter grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-5 lg:grid-cols-2 lg:items-start" style={order(4)}>
          <Card title="سفارش‌های اخیر" action={more("/portal/orders")} flush>{d.orders.recent.length ? <ul className="divide-y">{d.orders.recent.map((o) => <li key={o.id}><Link href={`/portal/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span><Ltr className="font-medium text-title">{o.number}</Ltr><span className="block text-xs text-muted">{formatDate(o.created_at)}</span></span><span className="nums grid justify-items-end gap-1 whitespace-nowrap">{money(o.total)}<Status value={o.status} label={o.status_display} /></span></Link></li>)}</ul> : <Empty title="هنوز سفارشی ندارید" />}</Card>
          <Card title="پرداخت‌های اخیر" action={more("/portal/payments")} flush>{d.payments.length ? <ul className="divide-y">{d.payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span><Ltr className="font-medium text-title">{p.number}</Ltr><span className="block text-xs text-muted">{p.method_display}، {formatDate(p.paid_on)}{p.receipt_url && <>، <a href={p.receipt_url} target="_blank" rel="noreferrer" className="underline">رسید بانکی</a></>}</span></span><span className="nums grid justify-items-end gap-1 whitespace-nowrap">{money(p.amount)}<Status value={p.status} label={p.status_display} /></span></li>)}</ul> : <Empty title="پرداختی ثبت نشده است" />}</Card>
        </div>
        {technician && latest.data && latest.data.results.length > 0 && <Card title="آخرین قیمت‌ها" action={more("/portal/products")} flush><ul className="divide-y">{latest.data.results.map((p) => <li key={p.id}><Link href={`/portal/products/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span><span className="font-medium text-title">{p.name}</span><span className="block text-xs text-muted">{p.brand_name}، <Ltr>{p.sku}</Ltr></span></span><span className="nums">{p.price ? money(p.price.unit_price) : "-"}</span></Link></li>)}</ul></Card>}
        {d.campaigns.length > 0 && <section><h2 className="my-4 text-xl">{technician ? "تخفیف‌های فعال" : "جشنواره‌های فعال"}</h2><CampaignList campaigns={d.campaigns} /></section>}
      </div>
    </>
  );
}
