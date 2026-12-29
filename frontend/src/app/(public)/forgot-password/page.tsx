import type { Metadata } from "next";
import { ResetForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "بازیابی رمز عبور", robots: { index: false } };
export default function ForgotPage() {
  return <div className="bg-page"><div className="wrap grid min-h-[70vh] place-items-center py-14"><div className="w-full max-w-md rounded-xl border bg-white p-6 sm:p-8"><h1 className="mb-6 text-2xl">بازیابی رمز عبور</h1><ResetForm /></div></div></div>;
}
