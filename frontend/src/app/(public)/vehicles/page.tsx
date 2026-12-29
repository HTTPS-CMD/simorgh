import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle, Unavailable } from "@/components/site/page-title";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { toFa, yearRange } from "@/lib/format";

export const metadata: Metadata = { title: "قطعات بر اساس خودرو", description: "خودروساز و مدل را انتخاب کنید و قطعات سازگار با آن را ببینید." };

export default async function VehiclesPage() {
  const t = await publicApi<Taxonomy>("taxonomy/");
  if (!t) return <Unavailable />;
  return (
    <>
      <PageTitle title="قطعات بر اساس خودرو">خودروساز و مدل را انتخاب کنید تا دسته‌ها و قطعات سازگار با همان خودرو را ببینید.</PageTitle>
      <div className="wrap grid gap-12 py-12">
        {t.manufacturers.map((m) => {
          const models = t.vehicles.filter((v) => v.manufacturer === m.id);
          return models.length > 0 && (
            <section key={m.id} aria-labelledby={`m${m.id}`} className="grid gap-4 lg:grid-cols-[14rem_1fr]">
              <h2 id={`m${m.id}`} className="text-xl">{m.logo ? <img src={m.logo} alt={m.name} className="max-h-14 object-contain" /> : m.name}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{models.map((v) => (
                <li key={v.id}><Link href={`/vehicles/${v.id}`} className="group flex h-full items-center gap-4 rounded-xl border p-4 transition-colors hover:border-navy/40 hover:bg-page">{v.image && <img src={v.image} alt="" className="h-14 w-20 object-contain" />}<span className="flex-1"><span className="block font-bold text-navy">{v.name}</span><span className="text-sm text-muted">{yearRange(v.year_from, v.year_to)}</span></span><span className="text-sm text-muted">{toFa(v.product_count)} قطعه</span></Link></li>
              ))}</ul>
            </section>
          );
        })}
        {t.manufacturers.length === 0 && <p className="text-muted">هنوز خودرویی در کاتالوگ ثبت نشده است.</p>}
      </div>
    </>
  );
}
