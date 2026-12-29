import type { Metadata } from "next";
import { ResetForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "بازیابی رمز عبور", robots: { index: false } };
export default function ForgotPage() {
  return <div className="wrap grid min-h-[70vh] place-items-center py-10"><div className="enter surface w-full max-w-lg rounded-3xl p-6 sm:p-10"><h1 className="mb-6 text-2xl sm:text-3xl">بازیابی رمز عبور</h1><ResetForm /></div></div>;
}
