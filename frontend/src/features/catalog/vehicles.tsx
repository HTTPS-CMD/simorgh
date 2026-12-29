"use client";
import { ArrowRight, Search } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Morph } from "@/components/motion";
import { order } from "@/components/motion/order";
import { SPRING } from "@/components/motion/presets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/controls";
import { Empty } from "@/components/ui/display";
import type { Taxonomy, TaxonomyVehicle } from "@/lib/api/types";
import { type Maker, modelsOf, vehiclePath } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { toEn, toFa, yearRange } from "@/lib/format";
import { MakerRail } from "./makers";
import { MakerLogo, VehicleImage } from "./media";
import { useBase } from "./taxonomy";

/** Same letters whichever keyboard or digits were used. */
const plain = (text: string) => toEn(text).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, "").toLowerCase();

export function VehicleCard({ vehicle: v, maker, index = 0 }: { vehicle: TaxonomyVehicle; maker: Maker; index?: number }) {
  const base = useBase(), years = yearRange(v.year_from, v.year_to);
  return (
    <motion.div whileHover={{ y: -4 }} whileTap={{ scale: 0.985 }} transition={SPRING.press} className="h-full">
      <Link href={vehiclePath(base, maker, v)} className="group surface flex h-full flex-col overflow-hidden transition-shadow duration-300 hover:shadow-lift">
        <Morph id={`vehicle-${v.id}`} className="overflow-hidden"><VehicleImage src={v.image} name={`${maker.name} ${v.name}`} eager={index < 4} className="transition-transform duration-500 ease-out group-hover:scale-[1.035]" /></Morph>
        <span className="flex flex-1 flex-col p-3.5 sm:p-5">
          <span className="text-base font-extrabold text-title sm:text-xl">{v.name}</span>
          {years && <span className="mt-0.5 text-xs text-muted sm:text-sm">مدل {years}</span>}
          {v.description && <span className="mt-2 line-clamp-2 text-sm leading-6">{v.description}</span>}
          <span className={cn("mt-auto pt-3 text-xs font-bold sm:text-sm", v.product_count ? "text-title" : "font-normal text-muted")}>{v.product_count ? `${toFa(v.product_count)} قطعهٔ سازگار` : "هنوز قطعه‌ای ثبت نشده"}</span>
        </span>
      </Link>
    </motion.div>
  );
}

export function VehicleStep({ taxonomy, maker }: { taxonomy: Taxonomy; maker: Maker }) {
  const base = useBase(), [text, setText] = useState("");
  const models = modelsOf(taxonomy, maker), term = plain(text);
  const found = term ? models.filter((v) => plain(`${maker.name}${v.brand}${v.name}`).includes(term)) : models;
  return (
    <div className="grid gap-6 sm:gap-8">
      <MakerRail taxonomy={taxonomy} current={maker} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <Morph id={`maker-${maker.id}`} className="grid size-18 shrink-0 place-items-center rounded-2xl bg-card shadow-card sm:size-24"><MakerLogo maker={maker} className="size-[62%] text-sm" /></Morph>
        <div className="min-w-0 flex-1"><h1 className="text-2xl sm:text-4xl">خودروهای {maker.name}</h1><p className="mt-1 text-sm text-muted sm:text-base">{toFa(models.length)} مدل. خودرو را انتخاب کنید تا قطعات سازگار با آن را ببینید.</p></div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <label className="relative min-w-48 flex-1 lg:w-72"><span className="sr-only">جستجوی خودرو</span><Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted" aria-hidden /><Input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="جستجوی خودرو" className="ps-10" /></label>
          <Button asChild variant="outline"><Link href={`${base}/catalog`}><ArrowRight />بازگشت به برندها</Link></Button>
        </div>
      </div>
      {found.length ? (
        <ul key={term} className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {found.map((v, i) => <li key={v.id} className="enter" style={order(i)}><VehicleCard vehicle={v} maker={maker} index={i} /></li>)}
        </ul>
      ) : <div className="surface"><Empty title={term ? "خودرویی با این نام پیدا نشد" : "برای این خودروساز هنوز مدلی ثبت نشده است"}>{term && <Button variant="outline" size="sm" className="mt-2" onClick={() => setText("")}>پاک کردن جستجو</Button>}</Empty></div>}
    </div>
  );
}
