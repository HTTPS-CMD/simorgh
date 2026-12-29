"use client";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MakerLogo } from "@/features/catalog/media";
import type { Taxonomy } from "@/lib/api/types";
import { listedMakers, makerPath, modelsOf, vehiclePath } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { yearRange } from "@/lib/format";
import { SPRING } from "../motion/presets";
import { Button } from "../ui/button";
import { Select } from "../ui/controls";
import { SearchForm } from "./header";

/** The catalogue's three steps in one small form, for people who already know the car. */
export function VehicleFinder({ taxonomy }: { taxonomy: Taxonomy }) {
  const router = useRouter(), makers = listedMakers(taxonomy).slice(0, 4);
  const [maker, setMaker] = useState(makers[0]?.maker), [model, setModel] = useState("");
  if (!maker) return <SearchForm label="جستجو با کد قطعه" target="/products" />;
  const vehicle = modelsOf(taxonomy, maker).find((v) => String(v.id) === model);
  return (
    <div className="relative grid gap-5 overflow-hidden rounded-3xl bg-white p-5 text-ink shadow-float sm:p-7 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] lg:gap-10">
      <div><h2 className="text-lg sm:text-2xl">خودرو را انتخاب کنید</h2>
      <form className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); router.push(vehicle ? vehiclePath("", maker, vehicle) : makerPath("", maker)); }}>
        <div role="radiogroup" aria-label="خودروساز" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {makers.map(({ maker: m }) => {
            const on = m.id === maker.id;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => { setMaker(m); setModel(""); }} className="relative flex h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-page px-1 text-xs font-bold text-navy transition-colors hover:bg-orange-soft">
                {on && <motion.span layoutId="finder" transition={SPRING.soft} className="absolute inset-0 rounded-2xl bg-white shadow-[inset_0_0_0_2px_var(--color-orange)]" aria-hidden />}
                {m.logo && <span className="relative size-9"><MakerLogo maker={m} className="size-full" /></span>}<span className={cn("relative", !m.logo && "text-sm")}>{m.name}</span>
              </button>
            );
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Select aria-label="مدل خودرو" className="h-12" value={model} onChange={(e) => setModel(e.target.value)}><option value="">همهٔ مدل‌های {maker.name}</option>{modelsOf(taxonomy, maker).map((v) => <option key={v.id} value={v.id}>{v.name}{v.year_from ? `، ${yearRange(v.year_from, v.year_to)}` : ""}</option>)}</Select>
          <Button type="submit" size="lg">{vehicle ? "دیدن قطعات" : "دیدن خودروها"}<ArrowLeft /></Button>
        </div>
      </form></div>
      <div className="border-t pt-5 lg:grid lg:content-center lg:border-s lg:border-t-0 lg:ps-10 lg:pt-0"><p className="font-extrabold text-navy sm:text-lg">کد قطعه را دارید؟</p><p className="mt-1 mb-3 text-sm leading-7 text-muted">کد روی جعبه یا نام قطعه را بنویسید؛ فاصله و خط تیره مهم نیست.</p><SearchForm label="جستجو با کد قطعه" target="/products" /></div>
    </div>
  );
}
