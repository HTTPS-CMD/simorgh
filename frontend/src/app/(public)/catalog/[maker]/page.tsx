import type { Metadata } from "next";
import { Unavailable } from "@/components/site/page-title";
import { VehicleStep } from "@/features/catalog/vehicles";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { findMaker, fromUrl, makerPath } from "@/lib/catalog";
import { missing, SeoCrumbs, seoMeta } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/catalog/[maker]">): Promise<Metadata> {
  const { maker: slug } = await params, t = await publicApi<Taxonomy>("taxonomy/"), maker = t && findMaker(t, slug);
  return maker ? seoMeta("manufacturer", maker.id) : { title: "خودروساز پیدا نشد" };
}
export default async function MakerPage({ params }: PageProps<"/catalog/[maker]">) {
  const { maker: slug } = await params, taxonomy = await publicApi<Taxonomy>("taxonomy/");
  if (!taxonomy) return <Unavailable />;
  const maker = findMaker(taxonomy, slug);
  if (!maker) return missing(`/catalog/${fromUrl(slug)}`);
  return <div className="wrap py-8 sm:py-10"><SeoCrumbs path={makerPath("", maker)} className="mb-5" items={[{ label: "کاتالوگ قطعات", href: "/catalog" }, { label: maker.name }]} /><VehicleStep taxonomy={taxonomy} maker={maker} /></div>;
}
