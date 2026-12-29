import type { Metadata } from "next";
import { contactRows } from "@/components/site/footer";
import { PageTitle } from "@/components/site/page-title";
import { ContactForm } from "@/features/contact-form";
import { getSettings } from "@/lib/api/server";
import { seoMeta } from "@/lib/seo";

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/contact");
export default async function ContactPage() {
  const rows = contactRows(await getSettings());
  return (
    <>
      <PageTitle title="تماس با ما">پیام شما به واحد فروش می‌رسد و با شمارهٔ موبایلی که می‌نویسید تماس می‌گیریم.</PageTitle>
      <div className="wrap grid gap-8 py-8 sm:py-10 lg:grid-cols-[3fr_2fr]">
        <div className="surface h-fit rounded-3xl p-5 sm:p-10"><ContactForm /></div>
        {rows.length > 0 && <dl className="grid content-start gap-5">{rows.map((r) => <div key={r.label} className="border-t pt-4"><dt className="text-sm text-muted">{r.label}</dt><dd className="mt-1 text-lg text-title">{r.href ? <a href={r.href} className="hover:underline"><bdi>{r.value}</bdi></a> : r.value}</dd></div>)}</dl>}
      </div>
    </>
  );
}
