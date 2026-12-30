import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth-layout";
import { GoogleAnalytics } from "@/components/site/analytics";
import { Unavailable } from "@/components/site/page-title";
import { RegisterForm } from "@/features/register-form";
import { publicApi } from "@/lib/api/server";
import type { Schema } from "@/lib/api/types";
import { getSeo, seoMeta } from "@/lib/seo";

export const generateMetadata = (): Promise<Metadata> => seoMeta("page", "/cooperate");
export default async function CooperatePage() {
  const [provinces, seo] = await Promise.all([publicApi<Schema["Province"][]>("provinces/"), getSeo()]);
  if (!provinces) return <Unavailable />;
  return (
    <AuthPanel wide title="درخواست همکاری" note="مشخصات کسب‌وکار و تصویر مدارک را بفرستید. بعد از تأیید کارشناس، قیمت‌ها و سفارش در پنل شما فعال می‌شود." foot={<>قبلاً ثبت‌نام کرده‌اید؟ <Link href="/login" className="inline-flex min-h-6 items-center font-bold text-title underline underline-offset-4">وارد شوید</Link></>}>
      {seo?.ga4 && <GoogleAnalytics id={seo.ga4} />}
      <RegisterForm provinces={provinces} />
    </AuthPanel>
  );
}
