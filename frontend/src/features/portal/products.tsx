"use client";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { order } from "@/components/motion/order";
import { ErrorState, PageSkeleton } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { Page, PortalProduct } from "@/lib/api/types";
import { Crumbs } from "../catalog/crumbs";
import { ProductDetail } from "../catalog/detail";
import { ProductCard } from "../catalog/product-card";
import { useTaxonomy } from "../catalog/taxonomy";

export function PortalProductPage() {
  const { id } = useParams<{ id: string }>();
  const { taxonomy } = useTaxonomy();
  const { data: p, error } = useQuery({ queryKey: ["portal-product", id], queryFn: () => api<PortalProduct>(`portal/products/${id}/`) });
  const related = useQuery({ queryKey: ["portal-related", p?.category], queryFn: () => api<Page<PortalProduct>>("portal/products/", { params: { category: p!.category, page_size: 5 } }), enabled: Boolean(p) });
  if (error) return <ErrorState error={error} />;
  if (!p) return <PageSkeleton />;
  const others = (related.data?.results ?? []).filter((x) => x.id !== p.id).slice(0, 4);
  return (
    <>
      <title>{`${p.name} | ایرانیان پارت سیمرغ`}</title>
      <Crumbs className="mb-5" items={[{ label: "کاتالوگ قطعات", href: "/portal/catalog" }, { label: p.category_name, href: `/portal/products?category=${p.category}` }, { label: p.name }]} />
      <ProductDetail product={p} taxonomy={taxonomy} base="/portal" />
      {others.length > 0 && <section className="mt-12"><h2 className="mb-5 text-2xl">قطعات دیگر در {p.category_name}</h2><ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{others.map((x, i) => <li key={x.id} className="enter" style={order(i)}><ProductCard product={x} /></li>)}</ul></section>}
    </>
  );
}
