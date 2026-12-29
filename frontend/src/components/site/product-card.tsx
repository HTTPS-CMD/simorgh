import { Cog } from "lucide-react";
import Link from "next/link";
import type { Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";

export function ProductImage({ src, alt = "", className }: { src?: string | null; alt?: string; className?: string }) {
  return (
    <span className={cn("grid place-items-center overflow-hidden bg-page", src ? "aspect-[4/3]" : "aspect-[2/1]", className)}>
      {src ? <img src={src} alt={alt} loading="lazy" className="size-full object-contain mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.03]" /> : <Cog className="size-10 text-navy/18" strokeWidth={1.2} aria-hidden />}
    </span>
  );
}
export function ProductCard({ product: p }: { product: Schema["PublicProduct"] }) {
  return (
    <Link href={`/products/${p.id}`} className="group flex h-full flex-col overflow-hidden rounded-xl border bg-white transition-[border-color,translate] duration-200 hover:-translate-y-0.5 hover:border-navy/35">
      <ProductImage src={p.images[0]} alt={p.name} />
      <span className="flex flex-1 flex-col p-3 sm:p-4">
        <span className="text-sm font-bold sm:text-base text-navy">{p.name}</span>
        <span className="mt-1 text-xs text-muted sm:text-sm">{p.brand_name}، {p.category_name}</span>
        <bdi dir="ltr" className="mt-auto pt-3 text-end text-xs text-muted">{p.sku}</bdi>
      </span>
    </Link>
  );
}
