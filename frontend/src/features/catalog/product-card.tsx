"use client";
import { Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Tilt, TiltLayer } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Details, Ltr } from "@/components/ui/display";
import { Dialog } from "@/components/ui/overlay";
import type { PortalProduct, Schema } from "@/lib/api/types";
import { toFa } from "@/lib/format";
import { BuyBox, CartControl, PriceTag, Stock } from "./buy";
import { ProductImage } from "./media";
import { useBase } from "./taxonomy";

/** Guests receive products without price and stock; the server decides which kind this is. */
export type AnyProduct = Schema["PublicProduct"] | PortalProduct;
export const isPriced = (p: AnyProduct): p is PortalProduct => "available_quantity" in p;

function fits(p: AnyProduct, vehicle?: number) {
  const [first, ...rest] = vehicle ? [...p.vehicles].sort((a, b) => Number(b.id === vehicle) - Number(a.id === vehicle)) : p.vehicles;
  return first ? `${first.name}${rest.length ? ` و ${toFa(rest.length)} خودروی دیگر` : ""}` : "";
}

export function QuickView({ product: p, onClose }: { product: AnyProduct; onClose: () => void }) {
  const base = useBase();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={p.name} size="lg" light>
      <div className="grid gap-6 md:grid-cols-2">
        <ProductImage src={p.images[0]} category={p.category} name={p.name} eager className="rounded-2xl" />
        <div className="grid content-start gap-5">
          <Details items={[["کد قطعه", <Ltr key="s">{p.sku}</Ltr>], ["برند", p.brand_name], ["دسته", p.category_name], ["خودروهای سازگار", p.vehicles.map((v) => v.name).join("، ")]]} />
          <BuyBox id={p.id} />
          <Button asChild variant="ghost" className="justify-self-start"><Link href={`${base}/products/${p.id}`}>صفحهٔ کامل قطعه</Link></Button>
        </div>
      </div>
    </Dialog>
  );
}

export function ProductCard({ product: p, vehicle, eager }: { product: AnyProduct; vehicle?: number; eager?: boolean }) {
  const base = useBase(), href = `${base}/products/${p.id}`, compatible = fits(p, vehicle);
  const [open, setOpen] = useState(false);
  return (
    <Tilt className="group surface relative flex h-full flex-col">
      <Link href={href} className="flex flex-1 flex-col rounded-2xl" aria-label={p.name}>
        <span className="block overflow-hidden rounded-t-2xl bg-page"><TiltLayer depth={5} className="scale-[1.06]"><ProductImage src={p.images[0]} category={p.category} name={p.name} eager={eager} /></TiltLayer></span>
        <span className="flex flex-1 flex-col p-3 pb-2 sm:p-4 sm:pb-2">
          <span className="text-xs text-muted">{p.brand_name}</span>
          <span className="mt-0.5 line-clamp-2 text-sm leading-6 font-extrabold text-title sm:text-base sm:leading-7">{p.name}</span>
          <Ltr className="mt-1 text-end text-xs text-muted">{p.sku}</Ltr>
          {compatible && <span className="mt-2 line-clamp-1 text-xs">{compatible}</span>}
        </span>
      </Link>
      <Button variant="outline" size="iconSm" aria-label={`نمایش سریع ${p.name}`} onClick={() => setOpen(true)} className="absolute end-2.5 top-2.5 hidden border-0 bg-card/95 opacity-0 shadow-card transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 md:inline-flex"><Eye /></Button>
      {isPriced(p) && (
        <div className="enter grid gap-2.5 px-3 pb-3 sm:px-4 sm:pb-4">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1"><PriceTag product={p} /><Stock product={p} /></div>
          {p.price && p.price.tiers.length > 0 && <p className="text-xs font-medium text-orange-ink">از {toFa(p.price.tiers[0].min_quantity)} {p.unit} ارزان‌تر</p>}
          <CartControl product={p} />
        </div>
      )}
      {open && <QuickView product={p} onClose={() => setOpen(false)} />}
    </Tilt>
  );
}

export function ProductRow({ product: p, vehicle }: { product: AnyProduct; vehicle?: number }) {
  const base = useBase(), compatible = fits(p, vehicle);
  return (
    <article className="surface grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 p-3 transition-shadow duration-300 hover:shadow-lift sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:gap-x-6 sm:p-4">
      <Link href={`${base}/products/${p.id}`} tabIndex={-1} aria-hidden data-mini><ProductImage src={p.images[0]} category={p.category} className="rounded-xl" /></Link>
      <div className="min-w-0">
        <Link href={`${base}/products/${p.id}`} className="font-extrabold text-title hover:underline sm:text-lg">{p.name}</Link>
        <p className="text-xs text-muted sm:text-sm">{p.brand_name}، {p.category_name}، <Ltr>{p.sku}</Ltr></p>
        {compatible && <p className="mt-1 text-xs sm:text-sm">{compatible}</p>}
      </div>
      {isPriced(p) ? <div className="col-span-2 grid grid-cols-[1fr_10.5rem] items-center gap-3 sm:col-span-1 sm:w-46 sm:grid-cols-1"><div className="flex flex-col gap-1"><PriceTag product={p} /><Stock product={p} /></div><CartControl product={p} /></div>
        : <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex"><Link href={`${base}/products/${p.id}`}>جزئیات</Link></Button>}
    </article>
  );
}
