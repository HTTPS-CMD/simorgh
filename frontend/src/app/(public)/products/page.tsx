import type { Metadata } from "next";
import { Unavailable } from "@/components/site/page-title";
import { ProductBrowser } from "@/features/catalog/browser";
import { Crumbs } from "@/features/catalog/crumbs";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";

export const metadata: Metadata = { title: "همهٔ قطعات", description: "جستجوی لوازم یدکی خودرو با کد، نام، دسته، برند و مدل خودرو." };

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [taxonomy, initial] = await Promise.all([publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { ...query, page_size: "24" })]);
  if (!taxonomy) return <Unavailable />;
  return (
    <div className="wrap py-8 sm:py-10">
      <Crumbs items={[{ label: "کاتالوگ قطعات", href: "/catalog" }, { label: "همهٔ قطعات" }]} />
      <h1 className="mt-2 mb-6 text-3xl sm:mb-8 sm:text-4xl">همهٔ قطعات</h1>
      <ProductBrowser taxonomy={taxonomy} initial={initial} />
    </div>
  );
}
