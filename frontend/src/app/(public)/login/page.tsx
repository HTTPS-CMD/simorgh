import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "ورود", robots: { index: false } };
export default function LoginPage() {
  return (
    <div className="bg-page"><div className="wrap grid min-h-[70vh] place-items-center py-14"><div className="w-full max-w-md rounded-xl border bg-white p-6 sm:p-8">
      <h1 className="text-2xl">ورود به پنل</h1><p className="mt-1 mb-6 text-sm text-muted">فروشنده، تعمیرکار و همکاران شرکت از همین صفحه وارد می‌شوند.</p>
      <Suspense><LoginForm /></Suspense>
      <p className="mt-6 border-t pt-5 text-sm">حساب ندارید؟ <Link href="/cooperate" className="font-medium text-navy underline underline-offset-4">درخواست همکاری بدهید</Link></p>
    </div></div></div>
  );
}
