"use client";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { Morph } from "@/components/motion";
import { order } from "@/components/motion/order";
import { SPRING } from "@/components/motion/presets";
import { Empty } from "@/components/ui/display";
import type { Taxonomy } from "@/lib/api/types";
import { listedMakers, type Maker, makerPath } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { MakerLogo } from "./media";
import { useBase } from "./taxonomy";

export function MakerGrid({ taxonomy, limit }: { taxonomy: Taxonomy; limit?: number }) {
  const base = useBase(), makers = listedMakers(taxonomy).slice(0, limit);
  if (!makers.length) return <div className="surface"><Empty title="هنوز خودروسازی ثبت نشده است" /></div>;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
      {makers.map(({ maker, count }, i) => (
        <li key={maker.id} className="enter" style={order(i)}>
          <motion.div whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }} transition={SPRING.press} className="h-full">
            <Link href={makerPath(base, maker)} className="group surface flex h-full flex-col p-3 transition-shadow duration-300 hover:shadow-lift sm:p-4">
              <Morph id={`maker-${maker.id}`} className="grid aspect-[4/3] place-items-center rounded-xl bg-page transition-colors duration-300 group-hover:bg-orange-soft">
                <MakerLogo maker={maker} className="h-[58%] w-[62%] text-lg sm:text-2xl" />
              </Morph>
              <span className="flex items-end justify-between gap-2 px-1 pt-4 pb-1">
                <span><span className="block font-extrabold text-title sm:text-lg">{maker.name}</span><span className="text-xs text-muted sm:text-sm">{toFa(count)} مدل خودرو</span></span>
                <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-page text-title transition-colors duration-300 group-hover:bg-orange group-hover:text-on-orange sm:grid"><ArrowLeft className="size-4.5" aria-hidden /></span>
              </span>
            </Link>
          </motion.div>
        </li>
      ))}
    </ul>
  );
}

/** Quick change of maker on the vehicles screen. The highlight slides to the chosen one. */
export function MakerRail({ taxonomy, current }: { taxonomy: Taxonomy; current: Maker }) {
  const base = useBase(), makers = listedMakers(taxonomy);
  if (makers.length < 2) return null;
  return (
    <nav aria-label="تغییر خودروساز" className="-mx-4 scroll-x px-4 md:mx-0 md:px-0">
      <ul className="flex w-max gap-2">
        {makers.map(({ maker }) => {
          const on = maker.id === current.id;
          return (
            <li key={maker.id}>
              <Link href={makerPath(base, maker)} aria-current={on ? "page" : undefined} className={cn("relative flex h-14 items-center gap-2.5 rounded-2xl px-4 text-sm font-bold transition-colors", on ? "text-white" : "bg-card text-title hover:bg-orange-soft")}>
                {on && <motion.span layoutId="maker-rail" transition={SPRING.soft} className="absolute inset-0 rounded-2xl bg-navy" aria-hidden />}
                {maker.logo && <span className="relative grid size-9 place-items-center rounded-lg bg-card p-1"><MakerLogo maker={maker} className="size-full" /></span>}
                <span className="relative">{maker.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
