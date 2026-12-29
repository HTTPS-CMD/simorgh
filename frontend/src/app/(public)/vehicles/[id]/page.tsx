import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/site/product-card";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toFa, yearRange } from "@/lib/format";

const find = async (id: string) => (await publicApi<Taxonomy>("taxonomy/"))?.vehicles.find((v) => String(v.id) === id);
export async function generateMetadata({ params }: PageProps<"/vehicles/[id]">): Promise<Metadata> {
  const v = await find((await params).id);
  return { title: v ? `قطعات ${v.brand} ${v.name}` : "خودرو پیدا نشد" };
}
export default async function VehiclePage({ params, searchParams }: PageProps<"/vehicles/[id]">) {
  const { id } = await params, query = await searchParams;
  const category = typeof query.category === "string" ? query.category : undefined, page = Number(query.page) || 1;
  const vehicle = await find(id);
  if (!vehicle) notFound();
  const [categories, products] = await Promise.all([
    publicApi<{ id: number; name: string; parent: string | null; product_count: number }[]>(`vehicles/${id}/categories/`),
    publicApi<Page<Schema["PublicProduct"]>>("products/", { vehicle: id, category, page: String(page), page_size: "24" }),
  ]);
  const chip = (on: boolean) => cn("flex min-h-10 items-center rounded-lg border px-4 text-sm transition-colors", on ? "border-navy bg-navy text-white" : "bg-white hover:border-navy/40");
  const link = (p: number) => `/vehicles/${id}?${new URLSearchParams({ ...(category ? { category } : {}), page: String(p) })}`;
  return (
    <>
      <div className="border-b bg-page"><div className="wrap flex items-center justify-between gap-6 py-10"><div><nav className="mb-2 text-sm text-muted" aria-label="مسیر"><Link href="/vehicles" className="hover:underline">خودروها</Link> / {vehicle.brand}</nav><h1 className="text-3xl">قطعات {vehicle.name}</h1><p className="mt-2 text-muted">{[vehicle.brand, yearRange(vehicle.year_from, vehicle.year_to)].filter(Boolean).join("، ")}</p></div>{vehicle.image && <img src={vehicle.image} alt={vehicle.name} className="hidden h-32 object-contain sm:block" />}</div></div>
      <div className="wrap py-10">
        <nav aria-label="دسته‌ها"><ul className="mb-8 flex flex-wrap gap-2"><li><Link href={`/vehicles/${id}`} className={chip(!category)}>همه</Link></li>{categories?.map((c) => <li key={c.id}><Link href={`/vehicles/${id}?category=${c.id}`} className={chip(category === String(c.id))}>{c.name}، {toFa(c.product_count)}</Link></li>)}</ul></nav>
        {products && products.results.length > 0 ? <><p className="mb-4 text-sm text-muted">{formatNumber(products.count)} قطعه</p><ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{products.results.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}</ul></> : <p className="text-muted">برای این خودرو هنوز قطعه‌ای ثبت نشده است.</p>}
        {products && (products.next || products.previous) && <nav aria-label="صفحه‌ها" className="mt-8 flex justify-center gap-2">{products.previous && <Link className={chip(false)} href={link(page - 1)}>قبلی</Link>}{products.next && <Link className={chip(false)} href={link(page + 1)}>بعدی</Link>}</nav>}
      </div>
    </>
  );
}
