import type { Metadata } from "next";
import Link from "next/link";
import { order } from "@/components/motion/order";
import { PageTitle, Unavailable } from "@/components/site/page-title";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { brandPath } from "@/lib/catalog";
import { toFa } from "@/lib/format";
import { seoMeta } from "@/lib/seo";

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/brands");
export default async function BrandsPage() {
  const t = await publicApi<Taxonomy>("taxonomy/");
  if (!t) return <Unavailable />;
  return (
    <>
      <PageTitle title="برندهای قطعه">هر برند را باز کنید تا قطعات موجود در کاتالوگ آن را ببینید.</PageTitle>
      <ul className="wrap grid grid-cols-2 gap-3 py-8 sm:gap-5 sm:py-10 lg:grid-cols-4">
        {t.brands.filter((b) => b.product_count > 0).map((b, i) => <li key={b.id} className="enter" style={order(Math.min(i, 12))}><Link href={brandPath(b)} className="surface flex h-full min-h-36 flex-col p-4 transition-[box-shadow,translate] duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-6"><span className="flex h-14 items-center text-lg font-extrabold text-title sm:text-xl">{b.logo ? <img src={b.logo} alt={b.name} className="max-h-14 object-contain" /> : b.name}</span>{b.description && <span className="mt-3 text-sm leading-7">{b.description}</span>}<span className="mt-auto pt-4 text-sm text-muted">{[b.country, `${toFa(b.product_count)} قطعه`].filter(Boolean).join("، ")}</span></Link></li>)}
        {t.brands.length === 0 && <li className="text-muted">هنوز برندی ثبت نشده است.</li>}
      </ul>
    </>
  );
}
