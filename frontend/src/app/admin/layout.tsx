import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLayout } from "@/features/admin/nav";

export const metadata: Metadata = { title: "پنل مدیریت", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense><AdminLayout>{children}</AdminLayout></Suspense>;
}
