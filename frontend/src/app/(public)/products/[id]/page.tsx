import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { order } from "@/components/motion/order";
import { Crumbs } from "@/features/catalog/crumbs";
import { ProductDetail } from "@/features/catalog/detail";
import { ProductCard } from "@/features/catalog/product-card";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";

const load = (id: string) => (/^\d+$/.test(id) ? publicApi<Schema["PublicProduct"]>(`products/${id}/`) : null);

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const p = await load((await params).id);
  return p ? { title: `${p.name} (${p.sku})`, description: `${p.name}، برند ${p.brand_name}، دستهٔ ${p.category_name}` } : { title: "قطعه پیدا نشد" };
}
export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const p = await load((await params).id);
  if (!p) notFound();
  const [taxonomy, related] = await Promise.all([publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { category: String(p.category), page_size: "5" })]);
  const others = (related?.results ?? []).filter((x) => x.id !== p.id).slice(0, 4);
  return (
    <div className="wrap py-6 sm:py-10">
      <Crumbs className="mb-5" items={[{ label: "کاتالوگ قطعات", href: "/catalog" }, { label: p.category_name, href: `/products?category=${p.category}` }, { label: p.name }]} />
      <ProductDetail product={p} taxonomy={taxonomy} base="" />
      {others.length > 0 && <section className="mt-14"><h2 className="mb-5 text-2xl">قطعات دیگر در {p.category_name}</h2><ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{others.map((x, i) => <li key={x.id} className="enter" style={order(i)}><ProductCard product={x} /></li>)}</ul></section>}
    </div>
  );
}
