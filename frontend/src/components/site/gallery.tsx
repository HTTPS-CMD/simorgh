"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ProductImage } from "@/features/catalog/media";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { SPRING } from "../motion/presets";

export function ProductGallery({ images, name, category }: { images: readonly string[]; name: string; category: number }) {
  const [index, setIndex] = useState(0);
  return (
    <div>
      <div className="surface relative aspect-[4/3] overflow-hidden rounded-3xl">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={index} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={SPRING.soft} className="size-full"><ProductImage src={images[index]} category={category} name={name} eager /></motion.div>
        </AnimatePresence>
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex scroll-x gap-2 p-1">
          {images.map((src, i) => <li key={src} className="shrink-0"><button type="button" onClick={() => setIndex(i)} aria-label={`عکس ${toFa(i + 1)}`} aria-pressed={i === index} className={cn("size-20 overflow-hidden rounded-xl bg-white p-1.5 shadow-card transition-shadow", i === index && "shadow-[0_0_0_2px_var(--color-orange)]")}><img src={src} alt="" loading="lazy" className="size-full object-contain" /></button></li>)}
        </ul>
      )}
    </div>
  );
}
