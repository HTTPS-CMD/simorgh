import type { Metadata } from "next";
import { PageTitle, Unavailable } from "@/components/site/page-title";
import { PublicCatalog } from "@/features/public-catalog";
import { publicApi } from "@/lib/api/server";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";

export const metadata: Metadata = { title: "کاتالوگ قطعات", description: "جستجوی لوازم یدکی خودرو با کد، نام، دسته، برند و مدل خودرو." };

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const query = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const [taxonomy, initial] = await Promise.all([publicApi<Taxonomy>("taxonomy/"), publicApi<Page<Schema["PublicProduct"]>>("products/", { ...query, page_size: "24" })]);
  if (!taxonomy) return <Unavailable />;
  return (<><PageTitle title="کاتالوگ قطعات">قیمت و موجودی فقط برای همکاران ثبت‌شده و بعد از ورود نمایش داده می‌شود.</PageTitle><div className="wrap py-10"><PublicCatalog taxonomy={taxonomy} initial={initial} /></div></>);
}
