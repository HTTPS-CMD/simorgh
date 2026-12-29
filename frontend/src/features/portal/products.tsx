"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProductGallery } from "@/components/site/gallery";
import { ProductImage } from "@/components/site/product-card";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/controls";
import { Details, ErrorState, Ltr, PageHeader, PageSkeleton } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { PortalProduct, Quote, Taxonomy } from "@/lib/api/types";
import { formatNumber, toFa, yearRange } from "@/lib/format";
import { useMoney } from "@/lib/session";
import { CatalogBrowser } from "../catalog";
import { CART_KEY, useCart } from "./nav";

export function Quantity({ value, onChange, min = 1, max, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => { if (draft !== null) { const n = Number(draft); if (n >= min) onChange(n); setDraft(null); } };
  return (
    <span className="inline-flex items-center rounded-lg border bg-white" onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}>
      <Button variant="ghost" size="icon" aria-label="یکی بیشتر" disabled={max !== undefined && value >= max} onClick={() => onChange(value + 1)}><Plus /></Button>
      <NumberInput aria-label={label} value={draft ?? String(value)} onChange={setDraft} className="h-10 w-12 border-0 px-0 text-center" />
      <Button variant="ghost" size="icon" aria-label="یکی کمتر" disabled={value <= min} onClick={() => onChange(value - 1)}><Minus /></Button>
    </span>
  );
}

function useAddToCart() {
  const client = useQueryClient();
  const { data: cart } = useCart();
  const [busy, setBusy] = useState(false);
  return {
    busy, inCart: (id: number) => cart?.lines.find((l) => l.product === id)?.quantity ?? 0,
    add: async (p: PortalProduct, quantity: number) => {
      setBusy(true);
      try {
        const have = cart?.lines.find((l) => l.product === p.id)?.quantity ?? 0;
        client.setQueryData(CART_KEY, await api<Quote>("portal/cart/", { method: "PUT", body: { product: p.id, quantity: have + quantity } }));
        toast.success(`${toFa(quantity)} ${p.unit} «${p.name}» به سبد اضافه شد.`);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
  };
}

function Stock({ product: p }: { product: PortalProduct }) {
  return p.available_quantity > 0 ? <span className="text-xs text-ok">موجود: {formatNumber(p.available_quantity)} {p.unit}</span> : <span className="text-xs text-bad">ناموجود</span>;
}
function PriceTag({ product: p, large }: { product: PortalProduct; large?: boolean }) {
  const { money } = useMoney();
  if (!p.price) return <span className="text-sm text-muted">قیمت تعیین نشده</span>;
  return <span className="nums"><strong className={large ? "text-2xl text-navy" : "text-navy"}>{money(p.price.unit_price)}</strong>{Number(p.price.discount) > 0 && <s className="ms-2 text-xs text-muted">{money(p.price.list_price, false)}</s>}</span>;
}

function PortalCard({ product: p }: { product: PortalProduct }) {
  const { add, busy, inCart } = useAddToCart();
  const minimum = p.min_order_quantity ?? 1, can = p.price && p.available_quantity >= minimum, have = inCart(p.id);
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border bg-white">
      <Link href={`/portal/products/${p.id}`} className="flex flex-1 flex-col"><ProductImage src={p.images[0]} alt={p.name} /><span className="flex flex-1 flex-col gap-0.5 p-3 sm:p-4"><span className="text-sm font-bold text-navy sm:text-base">{p.name}</span><span className="text-xs text-muted">{p.brand_name}، <Ltr>{p.sku}</Ltr></span></span></Link>
      <div className="grid gap-2 px-3 pb-3 sm:px-4 sm:pb-4"><div className="flex flex-wrap items-baseline justify-between gap-x-3"><PriceTag product={p} /><Stock product={p} /></div>
        {p.price && p.price.tiers.length > 0 && <p className="text-xs text-orange-deep">از {toFa(p.price.tiers[0].min_quantity)} {p.unit} ارزان‌تر</p>}
        <Button size="sm" variant={have ? "outline" : "primary"} disabled={!can} loading={busy} onClick={() => add(p, have ? 1 : minimum)}>{have ? `${toFa(have)} در سبد، یکی دیگر` : can ? "افزودن به سبد" : "ناموجود"}</Button></div>
    </article>
  );
}

const useTaxonomy = () => useQuery({ queryKey: ["taxonomy"], queryFn: () => api<Taxonomy>("public/taxonomy/"), staleTime: 300_000 });
export function PortalProducts() {
  const { data, error, refetch } = useTaxonomy();
  return <><PageHeader title="کاتالوگ محصولات">{<Button asChild variant="outline"><Link href="/portal/quick-order">سفارش با کد قطعه</Link></Button>}</PageHeader>{error ? <ErrorState error={error} retry={refetch} /> : data ? <CatalogBrowser<PortalProduct> endpoint="portal/products/" taxonomy={data} withStock render={(p) => <PortalCard product={p} />} /> : <PageSkeleton />}</>;
}

export function PortalProductPage() {
  const { id } = useParams<{ id: string }>();
  const { money } = useMoney();
  const { add, busy, inCart } = useAddToCart();
  const [picked, setPicked] = useState<number | null>(null);
  const { data: p, error } = useQuery({ queryKey: ["portal-product", id], queryFn: () => api<PortalProduct>(`portal/products/${id}/`) });
  if (error) return <ErrorState error={error} />;
  if (!p) return <PageSkeleton />;
  const minimum = p.min_order_quantity ?? 1, quantity = picked ?? minimum;
  return (
    <>
      <PageHeader title={p.name} crumbs={[{ label: "کاتالوگ", href: "/portal/products" }, { label: p.category_name, href: `/portal/products?category=${p.category}` }]} />
      <div className="grid gap-6 rounded-xl border bg-white p-5 lg:grid-cols-2 lg:p-8">
        <ProductGallery images={p.images} name={p.name} />
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><PriceTag product={p} large /><Stock product={p} /></div>
          {p.price?.campaign && <p className="mt-1 text-sm text-orange-deep">{p.price.campaign}</p>}
          {p.price && p.price.tiers.length > 0 && <table className="nums mt-4 w-full rounded-lg bg-orange-soft text-sm"><caption className="mb-1 text-start text-xs text-muted">قیمت در خرید بیشتر</caption><tbody>{p.price.tiers.map((t) => <tr key={t.min_quantity} className="border-b border-white last:border-0"><th scope="row" className="px-4 py-2 text-start font-normal">از {toFa(t.min_quantity)} {p.unit}</th><td className="px-4 py-2 text-end font-medium text-navy">{money(t.unit_price)}</td></tr>)}</tbody></table>}
          <div className="mt-5 flex flex-wrap items-center gap-3"><Quantity label="تعداد" value={quantity} min={minimum} onChange={setPicked} /><Button loading={busy} disabled={!p.price || quantity > p.available_quantity} onClick={() => add(p, quantity)}><ShoppingCart />افزودن به سبد</Button>{inCart(p.id) > 0 && <Link href="/portal/cart" className="text-sm text-navy underline underline-offset-4">{toFa(inCart(p.id))} {p.unit} در سبد دارید</Link>}</div>
          {quantity > p.available_quantity && p.available_quantity > 0 && <p className="mt-2 text-sm text-bad">موجودی قابل فروش {formatNumber(p.available_quantity)} {p.unit} است.</p>}
          <Details className="mt-6 border-t pt-6" items={[["کد قطعه", <Ltr key="s">{p.sku}</Ltr>], ["برند", p.brand_name], ["دسته", [p.parent_category_name, p.category_name].filter(Boolean).join("، ")], ["نوع قطعه", p.part_type], ["حداقل سفارش", `${toFa(minimum)} ${p.unit}`], ["خودروهای سازگار", p.vehicles.map((v) => `${v.name} ${yearRange(v.year_from, v.year_to)}`).join("، ")]]} />
          {p.description && <p className="mt-5 text-sm leading-7 whitespace-pre-line">{p.description}</p>}
        </div>
      </div>
    </>
  );
}
