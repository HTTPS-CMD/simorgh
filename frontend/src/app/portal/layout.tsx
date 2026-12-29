import type { Metadata } from "next";
import { Suspense } from "react";
import { PortalLayout } from "@/features/portal/nav";

export const metadata: Metadata = { title: "پنل همکار", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense><PortalLayout>{children}</PortalLayout></Suspense>;
}
