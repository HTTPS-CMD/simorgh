import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle, Unavailable } from "@/components/site/page-title";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { toFa } from "@/lib/format";

export const metadata: Metadata = { title: "برندهای قطعه", description: "برندهای لوازم یدکی که پخش می‌کنیم." };
export default async function BrandsPage() {
  const t = await publicApi<Taxonomy>("taxonomy/");
  if (!t) return <Unavailable />;
  return (
    <>
      <PageTitle title="برندهای قطعه">هر برند را باز کنید تا قطعات موجود در کاتالوگ آن را ببینید.</PageTitle>
      <ul className="wrap grid gap-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        {t.brands.map((b) => <li key={b.id}><Link href={`/products?brand=${b.id}`} className="flex h-full flex-col rounded-xl border p-6 transition-[border-color,translate] duration-200 hover:-translate-y-0.5 hover:border-navy/40"><span className="flex h-14 items-center text-xl font-bold text-navy">{b.logo ? <img src={b.logo} alt={b.name} className="max-h-14 object-contain" /> : b.name}</span>{b.description && <span className="mt-3 text-sm leading-7">{b.description}</span>}<span className="mt-auto pt-4 text-sm text-muted">{[b.country, `${toFa(b.product_count)} قطعه`].filter(Boolean).join("، ")}</span></Link></li>)}
        {t.brands.length === 0 && <li className="text-muted">هنوز برندی ثبت نشده است.</li>}
      </ul>
    </>
  );
}
