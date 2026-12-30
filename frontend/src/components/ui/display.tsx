"use client";
import { useId } from "react";
import { motion } from "motion/react";
import { CircleAlert, Inbox, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { SPRING } from "../motion/presets";
import { Button } from "./button";

export function Card({ className, title, action, children, flush }: { className?: string; title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; flush?: boolean }) {
  return (
    <section className={cn("surface min-w-0 overflow-hidden", className)}>
      {title && <header className="flex min-h-15 flex-wrap items-center justify-between gap-2 border-b border-line/70 px-5 py-2.5"><h2 className="text-base">{title}</h2>{action}</header>}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

type Tone = "ok" | "bad" | "wait" | "info" | "off";
const TONES: Record<Tone, string> = { ok: "bg-ok-soft text-ok", bad: "bg-bad-soft text-bad", wait: "bg-wait-soft text-wait", info: "bg-info-soft text-info", off: "bg-page text-muted" };
const BY_STATUS: Record<string, Tone> = {
  approved: "ok", active: "ok", delivered: "ok", paid: "ok", cleared: "ok", verified: "ok", posted: "ok", synced: "ok", done: "ok", sent: "ok", issued: "ok", committed: "ok", consumed: "ok",
  rejected: "bad", cancelled: "bad", bounced: "bad", failed: "bad", suspended: "bad", unpaid: "bad", reversed: "bad", discontinued: "bad", error: "bad",
  awaiting_review: "wait", pending: "wait", pending_review: "wait", awaiting_payment: "wait", pending_verification: "wait", under_review: "wait", partially_paid: "wait", received: "wait", preview: "wait", sending: "wait",
  preparing: "info", ready: "info", shipped: "info", credit: "info", deposited: "info", running: "info", update: "info", create: "ok",
};
export function Badge({ tone = "off", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone])}><span className="size-1.5 rounded-full bg-current" aria-hidden />{children}</span>;
}
export const Status = ({ value, label }: { value?: string | null; label?: string | null }) => (value ? <Badge tone={BY_STATUS[value] ?? "off"}>{label ?? value}</Badge> : <span className="text-muted">-</span>);

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("animate-pulse rounded-lg bg-navy/7", className)} aria-hidden />;
export const PageSkeleton = () => (
  <div className="grid gap-4" role="status" aria-label="در حال بارگذاری"><Skeleton className="h-9 w-56" /><div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-72" /></div>
);

export function Empty({ title, children, icon: Icon = Inbox }: { title: string; children?: React.ReactNode; icon?: LucideIcon }) {
  return <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><span className="mb-1 grid size-16 place-items-center rounded-full bg-page"><Icon className="size-7 text-navy/45" strokeWidth={1.5} aria-hidden /></span><p className="font-medium text-title">{title}</p>{children && <div className="max-w-md text-sm text-muted">{children}</div>}</div>;
}
export function ErrorState({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <CircleAlert className="size-8 text-bad" strokeWidth={1.5} aria-hidden /><p className="max-w-md text-sm">{error.message}</p>
      {retry && <Button variant="outline" size="sm" onClick={retry}>تلاش دوباره</Button>}
    </div>
  );
}

export type Crumb = { label: string; href?: string };
export function PageHeader({ title, crumbs, children, description }: { title: React.ReactNode; crumbs?: Crumb[]; children?: React.ReactNode; description?: React.ReactNode }) {
  return (
    <header className="no-print mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      {typeof title === "string" && <title>{`${title} | ایرانیان پارت سیمرغ`}</title>}
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="مسیر" className="mb-1 text-xs text-muted"><ol className="flex flex-wrap items-center gap-1.5">
            {crumbs.map((c, i) => <li key={i} className="flex items-center gap-1.5">{i > 0 && <span aria-hidden>/</span>}{c.href ? <Link href={c.href} className="inline-flex min-h-9 items-center hover:text-title hover:underline">{c.label}</Link> : <span>{c.label}</span>}</li>)}
          </ol></nav>
        )}
        <h1 className="flex flex-wrap items-center gap-3 text-2xl sm:text-[1.7rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Stat({ label, value, note, href, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; href?: string; tone?: "bad" | "wait" }) {
  const body = (
    <>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={cn("nums mt-1 text-lg font-bold sm:text-xl text-title", tone === "bad" && "text-bad", tone === "wait" && "text-wait")}>{value}</dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </>
  );
  const base = "surface block p-4 sm:p-5";
  return href ? <Link href={href} className={cn(base, "transition-[box-shadow,translate] duration-300 hover:-translate-y-0.5 hover:shadow-lift")}><dl>{body}</dl></Link> : <dl className={base}>{body}</dl>;
}
export const StatGrid = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] max-lg:[&>:last-child:nth-child(odd)]:col-span-2", className)}>{children}</div>
);

export function Details({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return <dl className={cn("grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2", className)}>{items.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 break-words text-title">{v || "-"}</dd></div>)}</dl>;
}
export const Ltr = ({ children, className }: { children: React.ReactNode; className?: string }) => <bdi dir="ltr" className={cn("nums", className)}>{children}</bdi>;

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (value: T) => void; items: { value: T; label: string; count?: number }[] }) {
  const group = useId();
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b">
      {items.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className="relative flex min-h-11 items-center gap-2 px-4 text-sm whitespace-nowrap text-muted transition-colors hover:text-title aria-selected:font-bold aria-selected:text-title">
          {t.label}{t.count ? <span className="nums rounded bg-navy/8 px-1.5 text-xs">{t.count.toLocaleString("fa-IR")}</span> : null}
          {value === t.value && <motion.span layoutId={`tab-${group}`} transition={SPRING.soft} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-orange" aria-hidden />}
        </button>
      ))}
    </div>
  );
}
