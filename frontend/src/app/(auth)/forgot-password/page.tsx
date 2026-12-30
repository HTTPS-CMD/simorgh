import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm } from "@/features/auth-forms";

export const metadata: Metadata = { title: "بازیابی رمز عبور", robots: { index: false } };
export default function ForgotPage() {
  return <Suspense><ResetForm /></Suspense>;
}
