import type { Metadata } from "next";
import Link from "next/link";
import { Unavailable } from "@/components/site/page-title";
import { MakerGrid } from "@/features/catalog/makers";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { SeoCrumbs, seoMeta } from "@/lib/seo";

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/catalog");

export default async function CatalogPage() {
  const taxonomy = await publicApi<Taxonomy>("taxonomy/");
  if (!taxonomy) return <Unavailable />;
  return (
    <div className="wrap py-8 sm:py-12">
      <SeoCrumbs path="/catalog" items={[{ label: "صفحهٔ اصلی", href: "/" }, { label: "کاتالوگ قطعات" }]} />
      <div className="mt-3 mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
        <div><h1 className="text-3xl sm:text-5xl sm:leading-snug">انتخاب خودروساز</h1><p className="mt-2 max-w-xl leading-8 text-muted sm:text-lg">برای مشاهده قطعات یدکی، ابتدا برند خودروی موردنظر خود را انتخاب کنید.</p></div>
        <Link href="/products" className="inline-flex min-h-11 items-center font-bold text-title underline underline-offset-8 hover:text-orange-ink">جستجو در همهٔ قطعات</Link>
      </div>
      <MakerGrid taxonomy={taxonomy} />
    </div>
  );
}
