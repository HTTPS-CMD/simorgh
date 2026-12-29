import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/site/gallery";
import { Button } from "@/components/ui/button";
import { Details, Ltr } from "@/components/ui/display";
import { publicApi } from "@/lib/api/server";
import type { Schema } from "@/lib/api/types";
import { toFa, yearRange } from "@/lib/format";

const load = (id: string) => (/^\d+$/.test(id) ? publicApi<Schema["PublicProduct"]>(`products/${id}/`) : null);

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const p = await load((await params).id);
  return p ? { title: `${p.name} (${p.sku})`, description: `${p.name}، برند ${p.brand_name}، دستهٔ ${p.category_name}` } : { title: "قطعه پیدا نشد" };
}
export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const p = await load((await params).id);
  if (!p) notFound();
  return (
    <div className="wrap py-10">
      <nav aria-label="مسیر" className="mb-6 text-sm text-muted"><Link href="/products" className="hover:underline">قطعات</Link> / <Link href={`/products?category=${p.category}`} className="hover:underline">{p.category_name}</Link></nav>
      <div className="grid gap-10 lg:grid-cols-2">
        <ProductGallery images={p.images} name={p.name} />
        <div>
          <h1 className="text-3xl">{p.name}</h1>
          <Details className="mt-6 border-y py-6" items={[["کد قطعه", <Ltr key="s">{p.sku}</Ltr>], ["برند", p.brand_name], ["دسته", [p.parent_category_name, p.category_name].filter(Boolean).join("، ")], ["نوع قطعه", p.part_type], ["واحد", p.unit], ["حداقل سفارش", `${toFa(p.min_order_quantity ?? 1)} ${p.unit}`]]} />
          {p.description && <p className="mt-6 leading-8 whitespace-pre-line">{p.description}</p>}
          <div className="mt-8 rounded-xl bg-page p-6"><p className="font-medium text-navy">قیمت همکاری و موجودی این قطعه در پنل شماست.</p><div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link href={`/login?next=${encodeURIComponent(`/portal/products/${p.id}`)}`}>ورود و دیدن قیمت</Link></Button><Button asChild variant="outline"><Link href="/cooperate">درخواست همکاری</Link></Button></div></div>
        </div>
      </div>
      {p.vehicles.length > 0 && <section className="mt-12"><h2 className="mb-4 text-xl">خودروهای سازگار</h2><ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{p.vehicles.map((v) => <li key={v.id} className="flex min-h-12 items-center justify-between gap-4 border-b text-sm"><Link href={`/vehicles/${v.id}`} className="font-medium text-navy hover:underline">{v.manufacturer} {v.name}</Link><span className="text-muted">{yearRange(v.year_from, v.year_to)}</span></li>)}</ul></section>}
    </div>
  );
}
