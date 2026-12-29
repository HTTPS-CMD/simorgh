import type { Metadata } from "next";
import { PageTitle, Unavailable } from "@/components/site/page-title";
import { RegisterForm } from "@/features/register-form";
import { publicApi } from "@/lib/api/server";
import type { Schema } from "@/lib/api/types";

export const metadata: Metadata = { title: "درخواست همکاری", description: "ثبت‌نام فروشگاه یدکی یا تعمیرگاه برای خرید عمدهٔ قطعه." };
export default async function CooperatePage() {
  const provinces = await publicApi<Schema["Province"][]>("provinces/");
  if (!provinces) return <Unavailable />;
  return (<><PageTitle title="درخواست همکاری">مشخصات کسب‌وکار و تصویر مدارک را بفرستید. بعد از تأیید کارشناس، قیمت‌ها و سفارش در پنل شما فعال می‌شود.</PageTitle><div className="wrap py-8 sm:py-10"><div className="surface max-w-5xl rounded-3xl p-5 sm:p-10"><RegisterForm provinces={provinces} /></div></div></>);
}
