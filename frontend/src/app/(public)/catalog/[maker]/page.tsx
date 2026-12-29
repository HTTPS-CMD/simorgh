import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Unavailable } from "@/components/site/page-title";
import { Crumbs } from "@/features/catalog/crumbs";
import { VehicleStep } from "@/features/catalog/vehicles";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { findMaker } from "@/lib/catalog";

export async function generateMetadata({ params }: PageProps<"/catalog/[maker]">): Promise<Metadata> {
  const { maker: slug } = await params, t = await publicApi<Taxonomy>("taxonomy/"), maker = t && findMaker(t, slug);
  return maker ? { title: `خودروهای ${maker.name}`, description: `مدل‌های ${maker.name} و قطعات یدکی سازگار با هرکدام.` } : { title: "خودروساز پیدا نشد" };
}
export default async function MakerPage({ params }: PageProps<"/catalog/[maker]">) {
  const { maker: slug } = await params, taxonomy = await publicApi<Taxonomy>("taxonomy/");
  if (!taxonomy) return <Unavailable />;
  const maker = findMaker(taxonomy, slug);
  if (!maker) notFound();
  return <div className="wrap py-8 sm:py-10"><Crumbs className="mb-5" items={[{ label: "کاتالوگ قطعات", href: "/catalog" }, { label: maker.name }]} /><VehicleStep taxonomy={taxonomy} maker={maker} /></div>;
}
