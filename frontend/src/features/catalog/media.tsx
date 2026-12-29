"use client";
import { CarFront, Cog } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { categoryImage, type Maker } from "@/lib/catalog";
import { useTaxonomy } from "./taxonomy";

/** An uploaded picture that turns into its stand-in when the file is missing or broken. */
function Picture({ src, alt, className, eager, fallback }: { src?: string | null; alt: string; className?: string; eager?: boolean; fallback: React.ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) return fallback;
  return <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setBroken(src)} className={className} />;
}

export function MakerLogo({ maker, className }: { maker: Maker; className?: string }) {
  return (
    <span className={cn("relative grid place-items-center", className)}>
      <Picture src={maker.logo} alt="" eager className="absolute inset-0 size-full object-contain" fallback={<span className="line-clamp-2 text-center text-[0.95em] leading-snug font-extrabold text-navy" aria-hidden>{maker.name}</span>} />
    </span>
  );
}

export function VehicleImage({ src, name, className, eager }: { src?: string | null; name: string; className?: string; eager?: boolean }) {
  return (
    <span className={cn("grid aspect-[3/2] place-items-center overflow-hidden bg-page", className)}>
      <Picture src={src} alt={name} eager={eager} className="size-full object-contain" fallback={<span className="grid justify-items-center gap-1.5 text-navy/35"><CarFront className="size-12" strokeWidth={1.1} aria-hidden /><span className="text-xs">عکس ثبت نشده</span></span>} />
    </span>
  );
}

/** The product's own photo. Without one, the photo of its category, and it says so. */
export function ProductImage({ src, category, name = "", className, eager }: { src?: string | null; category?: number; name?: string; className?: string; eager?: boolean }) {
  const { taxonomy } = useTaxonomy();
  const group = category === undefined ? null : categoryImage(taxonomy, category);
  return (
    <span className={cn("relative grid aspect-[4/3] place-items-center overflow-hidden bg-page", className)}>
      <Picture src={src} alt={name} eager={eager} className="size-full object-contain p-[5%] mix-blend-multiply" fallback={
        <><Picture src={group} alt="" eager={eager} className="size-full object-cover" fallback={<Cog className="size-1/4 max-w-16 text-navy/20" strokeWidth={1.2} aria-hidden />} />
          {group && <span className="absolute start-4 bottom-4 rounded-full bg-white/90 px-2 py-0.5 text-[0.68rem] leading-5 text-ink in-data-mini:hidden">عکس دسته</span>}</>} />
    </span>
  );
}
