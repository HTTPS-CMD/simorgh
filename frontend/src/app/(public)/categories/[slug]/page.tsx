import type { Metadata } from "next";
import Link from "next/link";
import { Unavailable } from "@/components/site/page-title";
import { ProductBrowser } from "@/features/catalog/browser";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { categoryPath, fromUrl } from "@/lib/catalog";
import { missing, SeoCrumbs, seoMeta } from "@/lib/seo";

type Props = PageProps<"/categories/[slug]">;
const load = async (params: Props["params"]) => { const slug = fromUrl((await params).slug), taxonomy = await publicApi<Taxonomy>("taxonomy/"); return { slug, taxonomy, category: taxonomy?.categories.find((c) => c.slug === slug) }; };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await load(params);
  return category ? seoMeta("category", category.id) : { title: "دسته پیدا نشد" };
}
export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug, taxonomy, category } = await load(params);
  if (!taxonomy) return <Unavailable />;
  if (!category) return missing(`/categories/${slug}`);
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const initial = await publicApi<Page<Schema["PublicProduct"]>>("products/", { ...query, category: String(category.id), page_size: "24" });
  const parent = taxonomy.categories.find((c) => c.id === category.parent), children = taxonomy.categories.filter((c) => c.parent === category.id);
  return (
    <div className="wrap py-6 sm:py-10">
      <SeoCrumbs path={categoryPath(category)} items={[{ label: "همهٔ قطعات", href: "/products" }, ...(parent ? [{ label: parent.name, href: categoryPath(parent) }] : []), { label: category.name }]} />
      <h1 className="mt-2 text-3xl sm:text-5xl sm:leading-snug">{category.name}</h1>
      {category.description && <p className="mt-2 max-w-3xl leading-8 whitespace-pre-line text-muted sm:text-lg">{category.description}</p>}
      {children.length > 0 && <ul className="mt-5 flex flex-wrap gap-2">{children.map((c) => <li key={c.id}><Link href={categoryPath(c)} className="inline-flex min-h-11 items-center rounded-full bg-white px-5 font-bold text-navy shadow-card transition-colors hover:bg-orange">{c.name}</Link></li>)}</ul>}
      <div className="mt-7"><ProductBrowser taxonomy={taxonomy} initial={initial} fixed={{ category: String(category.id) }} /></div>
    </div>
  );
}
