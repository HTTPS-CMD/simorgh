import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Unavailable } from "@/components/site/page-title";
import type { VehicleCategory } from "@/features/catalog/browser";
import { Crumbs } from "@/features/catalog/crumbs";
import { PartStep } from "@/features/catalog/parts";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { findMaker, findVehicle, makerPath } from "@/lib/catalog";

async function load(params: PageProps<"/catalog/[maker]/[vehicle]">["params"]) {
  const { maker: makerSlug, vehicle: vehicleSlug } = await params, taxonomy = await publicApi<Taxonomy>("taxonomy/");
  const maker = taxonomy && findMaker(taxonomy, makerSlug), vehicle = maker && findVehicle(taxonomy, maker, vehicleSlug);
  return { taxonomy, maker, vehicle };
}
export async function generateMetadata({ params }: PageProps<"/catalog/[maker]/[vehicle]">): Promise<Metadata> {
  const { maker, vehicle } = await load(params);
  return maker && vehicle ? { title: `قطعات یدکی ${vehicle.name}`, description: `قطعات یدکی سازگار با ${maker.name} ${vehicle.name} با کد، برند و دسته.` } : { title: "خودرو پیدا نشد" };
}
export default async function VehiclePartsPage({ params, searchParams }: PageProps<"/catalog/[maker]/[vehicle]">) {
  const { taxonomy, maker, vehicle } = await load(params);
  if (!taxonomy) return <Unavailable />;
  if (!maker || !vehicle) notFound();
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [initial, categories] = await Promise.all([
    publicApi<Page<Schema["PublicProduct"]>>("products/", { ...query, vehicle: String(vehicle.id), page_size: "24" }), publicApi<VehicleCategory[]>(`vehicles/${vehicle.id}/categories/`),
  ]);
  return (
    <div className="wrap py-6 sm:py-10">
      <Crumbs className="mb-5" items={[{ label: "کاتالوگ قطعات", href: "/catalog" }, { label: maker.name, href: makerPath("", maker) }, { label: vehicle.name }]} />
      <PartStep taxonomy={taxonomy} maker={maker} vehicle={vehicle} initial={initial} categories={categories} />
    </div>
  );
}
