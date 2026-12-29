import { getSettings, publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { listedMakers, makerPath } from "@/lib/catalog";
import { absolute, getSeo } from "@/lib/seo";

/** A short map of the site for AI assistants. */
export async function GET() {
  const [seo, s, t] = await Promise.all([getSeo(), getSettings(), publicApi<Taxonomy>("taxonomy/")]);
  if (!seo?.llms || seo.blocked) return new Response("Not found", { status: 404 });
  const link = (name: string, path: string, note = "") => `- [${name}](${absolute(path)})${note ? `: ${note}` : ""}`;
  const text = [
    `# ${s["company.name"]}`, "", `> ${s["company.about"].replace(/\s+/g, " ") || "پخش عمدهٔ لوازم یدکی خودرو به فروشگاه‌ها و تعمیرگاه‌ها. قیمت و موجودی فقط برای همکاران تأییدشده نمایش داده می‌شود."}`, "",
    "## صفحه‌ها", link("کاتالوگ بر اساس خودرو", "/catalog"), link("همهٔ قطعات", "/products", "جستجو با ?search="), link("درخواست همکاری", "/cooperate"), link("تماس با ما", "/contact"), "",
    ...(t ? ["## خودروسازها", ...listedMakers(t).map(({ maker, count }) => link(maker.name, makerPath("", maker), `${count} مدل`)), "", "## دسته‌ها", ...t.categories.filter((c) => c.parent === null).map((c) => link(c.name, `/categories/${encodeURIComponent(c.slug)}`, c.description)), "",
      "## برندها", ...t.brands.map((b) => link(b.name, `/brands/${encodeURIComponent(b.slug)}`, b.description))] : []),
  ];
  return new Response(`${text.join("\n")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
