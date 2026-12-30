import Link from "next/link";
import { ProductGallery } from "@/components/site/gallery";
import { Ltr } from "@/components/ui/display";
import type { Taxonomy } from "@/lib/api/types";
import { brandPath, categoryPath, vehicleHref } from "@/lib/catalog";
import { toFa, yearRange } from "@/lib/format";
import { BuyBox } from "./buy";
import { type AnyProduct } from "./product-card";

/** One product, on the site and in the panel. The buy box decides what this person may see. */
export function ProductDetail({ product: p, taxonomy, base }: { product: AnyProduct; taxonomy: Taxonomy | null; base: "" | "/portal" }) {
  // The site has a page for every brand and category; the panel filters its own list instead.
  const brand = base ? undefined : taxonomy?.brands.find((b) => b.id === p.brand), category = base ? undefined : taxonomy?.categories.find((c) => c.id === p.category);
  const facts: [string, React.ReactNode][] = [
    ["کد قطعه", <Ltr key="s">{p.sku}</Ltr>], ["برند", <Link key="b" href={brand ? brandPath(brand) : `${base}/products?brand=${p.brand}`} className="hover:underline">{p.brand_name}</Link>],
    ["دسته", <Link key="c" href={category ? categoryPath(category) : `${base}/products?category=${p.category}`} className="hover:underline">{[p.parent_category_name, p.category_name].filter(Boolean).join("، ")}</Link>],
    ["مشخصهٔ فنی", p.technical_code && <Ltr key="t">{p.technical_code}</Ltr>], ["نوع قطعه", p.part_type], ["تعداد در بسته", p.pack_info && toFa(p.pack_info)], ["حداقل سفارش", `${toFa(p.min_order_quantity ?? 1)} ${p.unit}`],
  ];
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10">
        <ProductGallery images={p.images} name={p.name} category={p.category} />
        <div className="surface h-fit rounded-3xl p-5 sm:p-8">
          <p className="text-sm text-muted">{p.brand_name}</p>
          <h1 className="mt-1 text-2xl sm:text-4xl sm:leading-snug">{p.name}</h1>
          <div className="mt-6"><BuyBox id={p.id} /></div>
          <dl className="mt-6 text-sm">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-line/70 py-3 last:border-0"><dt className="shrink-0 text-muted">{k}</dt><dd className="text-end font-medium text-title">{v}</dd></div>)}</dl>
        </div>
      </div>
      {p.description && <section className="mt-10 max-w-3xl"><h2 className="text-xl">توضیح قطعه</h2><p className="mt-2 leading-8 whitespace-pre-line">{p.description}</p></section>}
      {p.vehicles.length > 0 && (
        <section className="mt-10"><h2 className="text-xl">خودروهای سازگار</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {p.vehicles.map((v) => {
              const image = taxonomy?.vehicles.find((x) => x.id === v.id)?.image;
              return <li key={v.id}><Link href={vehicleHref(taxonomy, v.id, base)} className="surface flex h-full items-center gap-4 p-3 transition-shadow duration-300 hover:shadow-lift">{image && <img src={image} alt="" loading="lazy" className="aspect-[3/2] w-28 rounded-xl object-cover" />}<span><span className="block font-extrabold text-title">{v.name}</span><span className="block text-xs text-muted">{[v.manufacturer, yearRange(v.year_from, v.year_to)].filter(Boolean).join("، ")}</span></span></Link></li>;
            })}
          </ul>
        </section>
      )}
    </>
  );
}
