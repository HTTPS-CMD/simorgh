"use client";
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

/** The old page gives way to the new one. Browsers without view transitions simply show the next page. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return <ViewTransition key={usePathname()} enter="page" exit="page" default="none">{children}</ViewTransition>;
}
