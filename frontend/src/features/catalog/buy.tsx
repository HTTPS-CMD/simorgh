"use client";
import { useQuery } from "@tanstack/react-query";
import { Check, LockKeyhole, Minus, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Swap, Ticker } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/controls";
import { ErrorState, Skeleton } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { PortalProduct } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toFa } from "@/lib/format";
import { useMoney, useSession } from "@/lib/session";
import { useCartActions, useIsApproved } from "../cart";

export function Quantity({ value, onChange, min = 1, max, label, className }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { if (draft !== null) { const n = Number(draft); if (n >= min) onChange(n); setDraft(null); } };
  return (
    <span className={cn("inline-flex items-center rounded-xl bg-page p-0.5", className)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}>
      <Button variant="ghost" size="icon" className="rounded-[0.65rem] bg-card shadow-card" aria-label="یکی بیشتر" disabled={max !== undefined && value >= max} onClick={() => onChange(value + 1)}><Plus /></Button>
      <NumberInput aria-label={label} value={draft ?? String(value)} onChange={setDraft} className="nums h-10 w-12 min-w-0 flex-1 border-0 bg-transparent px-0 text-center font-bold" />
      <Button variant="ghost" size="icon" className="rounded-[0.65rem] bg-card shadow-card" aria-label="یکی کمتر" disabled={value <= min} onClick={() => onChange(value - 1)}><Minus /></Button>
    </span>
  );
}

/** The server decides again; this only keeps people from trying what cannot work. A listed product has no number to compare with. */
export const canBuy = (p: PortalProduct, quantity: number) => p.supply === "available" || (p.supply !== "unavailable" && p.available_quantity >= quantity);

export function Stock({ product: p, className }: { product: PortalProduct; className?: string }) {
  const on = canBuy(p, 1);
  return <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap", on ? "text-ok" : "text-bad", className)}><span className="size-1.5 rounded-full bg-current" aria-hidden />{!on ? "ناموجود" : p.supply === "available" ? "موجود" : `موجود: ${formatNumber(p.available_quantity)} ${p.unit}`}</span>;
}
export function PriceTag({ product: p, large }: { product: PortalProduct; large?: boolean }) {
  const { money } = useMoney();
  if (!p.price) return <span className="text-sm text-muted">قیمت تعیین نشده</span>;
  return (
    <span className="nums block">
      {Number(p.price.discount) > 0 && <s className="block text-xs text-muted">{money(p.price.list_price, false)}</s>}
      <strong className={cn("block font-extrabold text-title", large ? "text-3xl" : "text-[0.95rem] sm:text-lg")}>{money(p.price.unit_price)}</strong>
    </span>
  );
}

/** Add to cart, then the quantity itself. The change happens when the server has stored it. */
export function CartControl({ product: p, block }: { product: PortalProduct; block?: boolean }) {
  const { add, set, busy, inCart } = useCartActions();
  const minimum = p.min_order_quantity ?? 1, have = inCart(p.id), can = p.price && canBuy(p, minimum);
  return (
    <div className={cn("relative min-w-0", busy && "opacity-80")}>
      <Swap state={have ? "in" : "out"}>
        {have ? <Quantity label={`تعداد ${p.name}`} value={have} min={0} max={p.supply === "available" ? undefined : Math.max(have, p.available_quantity)} onChange={(n) => { if (!busy) void set(p, n); }} className="flex w-full" />
          : <Button size={block ? "md" : "sm"} className="h-11 w-full px-2" disabled={!can} loading={busy} onClick={() => add(p, minimum)}>{can ? "افزودن به سبد" : canBuy(p, minimum) ? "بدون قیمت" : "ناموجود"}</Button>}
      </Swap>
    </div>
  );
}

function GuestBox({ id }: { id: number }) {
  const { user } = useSession();
  return (
    <div className="rounded-2xl bg-page p-5 sm:p-6">
      <p className="flex items-start gap-3 font-bold text-title"><LockKeyhole className="mt-1 size-5 shrink-0 text-orange-ink" aria-hidden />قیمت همکاری و موجودی فقط برای حساب‌های تأییدشده نمایش داده می‌شود.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {user ? <Button asChild variant="navy"><Link href={user.kind === "staff" ? "/admin" : "/portal/registration"}>{user.kind === "staff" ? "پنل مدیریت" : "وضعیت درخواست همکاری"}</Link></Button>
          : <><Button asChild><Link href={`/login?next=${encodeURIComponent(`/portal/products/${id}`)}`}>ورود و دیدن قیمت</Link></Button><Button asChild variant="outline"><Link href="/cooperate">درخواست همکاری</Link></Button></>}
      </div>
    </div>
  );
}

function BuyPanel({ id }: { id: number }) {
  const { money } = useMoney();
  const { add, busy, inCart } = useCartActions();
  const [picked, setPicked] = useState<number | null>(null);
  const { data: p, error, refetch } = useQuery({ queryKey: ["portal-product", String(id)], queryFn: () => api<PortalProduct>(`portal/products/${id}/`) });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!p) return <Skeleton className="h-52" />;
  const minimum = p.min_order_quantity ?? 1, quantity = picked ?? minimum, have = inCart(p.id);
  return (
    <div className="enter rounded-2xl bg-page p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><PriceTag product={p} large /><Stock product={p} className="text-sm" /></div>
      {p.price?.campaign && <p className="mt-2 text-sm font-medium text-orange-ink">{p.price.campaign}</p>}
      {p.price && p.price.tiers.length > 0 && <table className="nums mt-4 w-full overflow-hidden rounded-xl bg-card text-sm"><caption className="mb-1.5 text-start text-xs text-muted">قیمت در خرید بیشتر</caption><tbody>{p.price.tiers.map((t) => <tr key={t.min_quantity} className="border-b last:border-0"><th scope="row" className="px-4 py-2.5 text-start font-normal">از {toFa(t.min_quantity)} {p.unit}</th><td className="px-4 py-2.5 text-end font-bold text-title">{money(t.unit_price)}</td></tr>)}</tbody></table>}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Quantity label="تعداد" value={quantity} min={minimum} onChange={setPicked} className="bg-card" />
        <Button size="lg" className="min-w-48 flex-1" loading={busy} disabled={!p.price || !canBuy(p, quantity)} onClick={() => add(p, quantity)}>{!busy && <ShoppingCart />}افزودن به سبد</Button>
      </div>
      {!canBuy(p, quantity) && p.supply !== "unavailable" && p.available_quantity > 0 && <p className="mt-2 text-sm text-bad">موجودی قابل فروش {formatNumber(p.available_quantity)} {p.unit} است.</p>}
      {have > 0 && <p className="enter mt-4 flex items-center gap-2 text-sm"><Check className="size-4 text-ok" aria-hidden /><span><Ticker value={toFa(have)} /> {p.unit} در سبد دارید.</span><Link href="/portal/cart" className="font-bold text-title underline underline-offset-4">دیدن سبد</Link></p>}
    </div>
  );
}

/** Price, stock and ordering of one product, or the way to get them. */
export function BuyBox({ id }: { id: number }) {
  const approved = useIsApproved(), { isPending } = useSession();
  if (isPending) return <Skeleton className="h-36 rounded-2xl" />;
  return approved ? <BuyPanel id={id} /> : <GuestBox id={id} />;
}
