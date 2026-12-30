import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminLayout } from "@/features/admin/nav";
import { MENU_SCRIPT } from "@/lib/menu";

export const metadata: Metadata = { title: "پنل مدیریت", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><script dangerouslySetInnerHTML={{ __html: MENU_SCRIPT }} /><Suspense><AdminLayout>{children}</AdminLayout></Suspense></>;
}
