import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "ورود", robots: { index: false } };
export default function LoginPage() {
  return (
    <div className="wrap grid items-center gap-10 py-8 sm:py-14 lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-2">
      <div className="relative hidden h-full max-h-[40rem] min-h-[32rem] overflow-hidden rounded-3xl lg:block"><Image src="/images/brake.jpg" alt="" fill sizes="640px" priority className="object-cover" /><div className="absolute inset-0 bg-linear-to-t from-navy-deep/85 to-navy-deep/10" /><p className="absolute inset-x-8 bottom-8 text-2xl leading-10 on-photo font-extrabold text-white">قیمت همکاری، موجودی، سفارش و حساب شما در یک پنل</p></div>
      <div className="enter surface mx-auto w-full max-w-lg rounded-3xl p-6 sm:p-10">
        <h1 className="text-2xl sm:text-3xl">ورود به پنل</h1><p className="mt-1 mb-7 text-muted">فروشنده، تعمیرکار و همکاران شرکت از همین صفحه وارد می‌شوند.</p>
        <Suspense><LoginForm /></Suspense>
        <p className="mt-7 border-t pt-6">حساب ندارید؟ <Link href="/cooperate" className="font-bold text-title underline underline-offset-4">درخواست همکاری بدهید</Link></p>
      </div>
    </div>
  );
}
