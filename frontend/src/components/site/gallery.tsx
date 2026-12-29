"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { ProductImage } from "./product-card";

export function ProductGallery({ images, name }: { images: readonly string[]; name: string }) {
  const [index, setIndex] = useState(0);
  return (
    <div>
      <ProductImage src={images[index]} alt={name} className="rounded-xl border" />
      {images.length > 1 && <ul className="mt-3 flex gap-2 overflow-x-auto">{images.map((src, i) => <li key={src}><button type="button" onClick={() => setIndex(i)} aria-label={`عکس ${toFa(i + 1)}`} aria-pressed={i === index} className={cn("size-16 overflow-hidden rounded-lg border bg-page", i === index && "border-navy")}><img src={src} alt="" className="size-full object-contain" /></button></li>)}</ul>}
    </div>
  );
}
