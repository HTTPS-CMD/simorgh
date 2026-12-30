"use client";
import Link from "next/link";
import { Card, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status } from "@/components/ui/display";
import { formatDate, formatDateTime, formatNumber, toFa } from "@/lib/format";
import { todayIso } from "@/lib/jalali";
import { useMoney, useSession } from "@/lib/session";
import { Chart } from "./charts";
import { type StaffDashboard, useStaffDashboard } from "./nav";

const more = (href: string) => <Link href={href} className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-title underline-offset-4 hover:underline">همه</Link>;
export function ChecksSoon({ checks }: { checks: NonNullable<StaffDashboard["finance"]>["checks_soon"] }) {
  const { money } = useMoney();
  const today = todayIso();
  if (!checks.length) return <Empty title="چک وصول‌نشده‌ای نیست" />;
  return <ul className="divide-y">{checks.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium text-title">{c.customer}</span><span className="text-xs text-muted"><Ltr>{c.number}</Ltr>، {c.bank}</span></span><span className="nums shrink-0 text-end">{money(c.amount)}<span className={`block text-xs ${c.due_date < today ? "text-bad" : "text-muted"}`}>{c.due_date < today ? "سررسید گذشته: " : "سررسید "}{formatDate(c.due_date)}</span></span></li>)}</ul>;
}

function change(now: string, before: string) {
  const a = Number(now), b = Number(before);
  if (!b) return "سی روز پیش از آن فروشی ثبت نشده";
  const p = Math.round(((a - b) / b) * 100);
  return p === 0 ? "برابر با سی روز پیش از آن" : `${formatNumber(Math.abs(p))}٪ ${p > 0 ? "بیشتر" : "کمتر"} از سی روز پیش از آن`;
}

export function AdminDashboard() {
  const { user } = useSession();
  const { money } = useMoney();
  const { data: d, error, refetch, isLoading } = useStaffDashboard();
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (isLoading) return <PageSkeleton />;
  if (!d) return <><PageHeader title="داشبورد" /><Card><Empty title="برای نقش شما بخشی در داشبورد تعریف نشده است">از منوی کنار وارد بخش‌های مجاز شوید.</Empty></Card></>;
  const o = d.orders, f = d.finance, s = d.sales, i = d.inventory;
  return (
    <>
      <PageHeader title="داشبورد" description={`${user?.full_name}، ${user?.role_name}`} />
      <div className="grid gap-4">
        {o && <StatGrid><Stat label="در انتظار بررسی فروش" value={toFa(o.by_status.pending_review ?? 0)} href="/admin/orders/status/pending_review" tone={o.by_status.pending_review ? "wait" : undefined} /><Stat label="در انتظار پرداخت" value={toFa(o.by_status.awaiting_payment ?? 0)} href="/admin/orders/status/awaiting_payment" /><Stat label="آماده‌سازی و آمادهٔ ارسال" value={toFa((o.by_status.preparing ?? 0) + (o.by_status.ready ?? 0))} href="/admin/orders/status/preparing" /><Stat label="سفارش‌های امروز" value={toFa(o.today)} note={o.pending_changes ? `${toFa(o.pending_changes)} درخواست تغییر باز` : undefined} href={o.pending_changes ? "/admin/change-requests" : "/admin/orders"} /></StatGrid>}
        {f && <StatGrid><Stat label="دریافت‌های در انتظار تأیید" value={toFa(f.pending_payments)} note={money(f.pending_amount)} href="/admin/finance/payments?status=pending" tone={f.pending_payments ? "wait" : undefined} /><Stat label="طلب از مشتریان" value={money(f.receivable)} href="/admin/finance/accounts" /><Stat label="دریافتی سی روز اخیر" value={money(f.received)} href="/admin/finance/payments" /><Stat label="چک‌های وصول‌نشده" value={money(f.checks_outstanding)} note={f.checks_overdue ? <span className="text-bad">{toFa(f.checks_overdue)} چک سررسید گذشته</span> : undefined} href="/admin/finance/checks" /></StatGrid>}
        {s && (
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Card title="فروش سی روز اخیر" action={more("/admin/reports/sales-daily")}><p className="nums mb-4 text-2xl font-bold text-title">{money(s.total)}<span className="block text-sm font-normal text-muted">{change(s.total, s.previous_total)}</span></p><Chart name="فروش روزانه" money labelTitle="روز" data={s.series.map((x) => ({ label: toFa(x.day), value: Number(x.amount) }))} /></Card>
            <Card title="فروش برندها" action={more("/admin/reports/sales-by-brand")}>{s.brands.length ? <Chart name="فروش سی روز اخیر" kind="rank" money labelTitle="برند" data={s.brands.map((b) => ({ label: b.name, value: Number(b.amount) }))} /> : <Empty title="فروشی در این بازه نیست" />}</Card>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          {o && <Card title="سفارش‌های اخیر" action={more("/admin/orders")} flush>{o.recent.length ? <ul className="divide-y">{o.recent.map((x) => <li key={x.id}><Link href={`/admin/orders/${x.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-page"><span className="min-w-0"><span className="block truncate font-medium text-title">{x.customer}</span><Ltr className="text-xs text-muted">{x.number}</Ltr></span><span className="nums grid shrink-0 justify-items-end gap-1">{money(x.total)}<Status value={x.status} label={x.status_display} /></span></Link></li>)}</ul> : <Empty title="سفارشی ثبت نشده است" />}</Card>}
          <div className="grid gap-4">
            {f && <Card title="چک‌های نزدیک به سررسید" action={more("/admin/finance/checks")} flush><ChecksSoon checks={f.checks_soon} /></Card>}
            {i && <Card title="کالاهای رو به اتمام" action={more("/admin/inventory")} flush>{i.items.length ? <ul className="divide-y">{i.items.map((x) => <li key={x.id} className="flex justify-between gap-3 px-5 py-3 text-sm"><span><span className="text-title">{x.name}</span><Ltr className="block text-xs text-muted">{x.sku}</Ltr></span><span className={x.available <= 0 ? "text-bad" : "text-wait"}>{x.available <= 0 ? "ناموجود" : `${formatNumber(x.available)} مانده`}</span></li>)}</ul> : <Empty title="همهٔ کالاها بالاتر از حد هشدارند" />}</Card>}
            {d.integration && <Card title="اتصال پارسیان" action={more("/admin/integration")}><p className="text-sm">{d.integration.enabled ? `آخرین همگام‌سازی: ${formatDateTime(d.integration.last_sync_at)}` : "اتصال پارسیان فعال نیست و موجودی از انبار داخلی خوانده می‌شود."}</p></Card>}
          </div>
        </div>
      </div>
    </>
  );
}
