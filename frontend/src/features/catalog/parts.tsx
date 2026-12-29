"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Morph } from "@/components/motion";
import { Button } from "@/components/ui/button";
import type { Page, Schema, Taxonomy, TaxonomyVehicle } from "@/lib/api/types";
import { type Maker, makerPath } from "@/lib/catalog";
import { yearRange } from "@/lib/format";
import { ProductBrowser, type VehicleCategory } from "./browser";
import { MakerLogo, VehicleImage } from "./media";
import { useBase } from "./taxonomy";

/** Third step: everything that fits the chosen vehicle. */
export function PartStep({ taxonomy, maker, vehicle, initial, categories, portal }: { taxonomy: Taxonomy; maker: Maker; vehicle: TaxonomyVehicle; initial?: Page<Schema["PublicProduct"]> | null; categories?: VehicleCategory[] | null; portal?: boolean }) {
  const base = useBase(), years = yearRange(vehicle.year_from, vehicle.year_to);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:gap-8">
      <header className="relative grid overflow-hidden rounded-3xl bg-navy text-white sm:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
          <p className="flex items-center gap-3 text-sm text-white/80">{maker.logo && <span className="grid size-10 place-items-center rounded-xl bg-white p-1.5"><MakerLogo maker={maker} className="size-full" /></span>}{[maker.name, years && `مدل ${years}`].filter(Boolean).join("، ")}</p>
          <h1 className="mt-3 text-2xl text-white sm:text-4xl">قطعات یدکی {vehicle.name}</h1>
          <p className="mt-2 text-sm leading-7 text-white/80 sm:text-base">تمامی قطعات سازگار با خودروی انتخابی را مشاهده کنید.</p>
          <div className="mt-5"><Button asChild variant="onDark"><Link href={makerPath(base, maker)}><ArrowRight />تغییر خودرو</Link></Button></div>
        </div>
        <Morph id={`vehicle-${vehicle.id}`} className="order-first overflow-hidden sm:order-none"><VehicleImage src={vehicle.image} name={`${maker.name} ${vehicle.name}`} eager className="h-full max-sm:max-h-56 max-sm:w-full [&_img]:object-cover" /></Morph>
      </header>
      <ProductBrowser taxonomy={taxonomy} vehicle={vehicle.id} initial={initial} categories={categories} portal={portal} />
    </div>
  );
}
