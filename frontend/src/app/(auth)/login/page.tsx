import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthPanel } from "@/components/auth-layout";
import { LoginForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "ورود", robots: { index: false } };
export default function LoginPage() {
  return (
    <AuthPanel title="ورود به پنل" note="مشتریان و کارکنان شرکت از همین صفحه وارد می‌شوند." foot={<>حساب ندارید؟ <Link href="/cooperate" className="inline-flex min-h-6 items-center font-bold text-title underline underline-offset-4">درخواست همکاری بدهید</Link></>}>
      <Suspense><LoginForm /></Suspense>
    </AuthPanel>
  );
}
