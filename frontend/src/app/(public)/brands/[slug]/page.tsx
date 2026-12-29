import type { Metadata } from "next";
import { Unavailable } from "@/components/site/page-title";
import { ProductBrowser } from "@/features/catalog/browser";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { brandPath, fromUrl } from "@/lib/catalog";
import { missing, SeoCrumbs, seoMeta } from "@/lib/seo";

type Props = PageProps<"/brands/[slug]">;
const load = async (params: Props["params"]) => { const slug = fromUrl((await params).slug), taxonomy = await publicApi<Taxonomy>("taxonomy/"); return { slug, taxonomy, brand: taxonomy?.brands.find((b) => b.slug === slug) }; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand } = await load(params);
  return brand ? seoMeta("brand", brand.id) : { title: "برند پیدا نشد" };
}
export default async function BrandPage({ params, searchParams }: Props) {
  const { slug, taxonomy, brand } = await load(params);
  if (!taxonomy) return <Unavailable />;
  if (!brand) return missing(`/brands/${slug}`);
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const initial = await publicApi<Page<Schema["PublicProduct"]>>("products/", { ...query, brand: String(brand.id), page_size: "24" });
  return (
    <div className="wrap py-6 sm:py-10">
      <SeoCrumbs path={brandPath(brand)} items={[{ label: "برندهای قطعه", href: "/brands" }, { label: brand.name }]} />
      <div className="mt-2 mb-7 flex flex-wrap items-center gap-5">
        {brand.logo && <span className="surface grid h-24 w-36 place-items-center p-4"><img src={brand.logo} alt="" className="max-h-full object-contain" /></span>}
        <div className="min-w-0 flex-1"><h1 className="text-3xl sm:text-5xl sm:leading-snug">قطعات {brand.name}</h1>{(brand.description || brand.country) && <p className="mt-2 max-w-3xl leading-8 whitespace-pre-line text-muted sm:text-lg">{[brand.description, brand.country && `کشور: ${brand.country}`].filter(Boolean).join("\n")}</p>}</div>
      </div>
      <ProductBrowser taxonomy={taxonomy} initial={initial} fixed={{ brand: String(brand.id) }} />
    </div>
  );
}
