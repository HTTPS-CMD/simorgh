"use client";
import { BadgePercent, Boxes, CreditCard, FileText, LayoutDashboard, type LucideIcon, PackageSearch, ScrollText, ShoppingCart, Wallet, Zap } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { type NavItem, PanelShell } from "@/components/panel/shell";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import type { Quote } from "@/lib/api/types";
import { toFa } from "@/lib/format";
import { useSession } from "@/lib/session";

const item = (label: string, href: string, icon: LucideIcon, need: string): NavItem => ({ label, href, icon, need: [need] });
const RETAILER = [
  item("داشبورد", "/portal", LayoutDashboard, "portal.orders"), item("کاتالوگ محصولات", "/portal/products", PackageSearch, "portal.catalog"), item("سفارش سریع", "/portal/quick-order", Zap, "portal.orders"),
  item("سفارش‌ها", "/portal/orders", Boxes, "portal.orders"), item("داشبورد مالی", "/portal/finance", Wallet, "portal.finance"), item("پرداخت‌ها", "/portal/payments", CreditCard, "portal.payments"),
  item("فاکتورها", "/portal/invoices", FileText, "portal.payments"), item("چک‌ها", "/portal/checks", ScrollText, "portal.finance"), item("درخواست اعتبار", "/portal/credit", Wallet, "portal.finance"), item("جشنواره‌ها", "/portal/campaigns", BadgePercent, "portal.catalog"),
];
const TECHNICIAN = [RETAILER[0], RETAILER[2], RETAILER[1], RETAILER[3], RETAILER[5], RETAILER[6], RETAILER[9]];

export const useIsApproved = () => {
  const { user } = useSession();
  return user?.customer?.registration_status === "approved" && user.customer.status === "active";
};
export const CART_KEY = ["cart"];
export const useCart = (enabled = true) => useQuery({ queryKey: CART_KEY, queryFn: () => api<Quote>("portal/cart/"), enabled });

export function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  const approved = useIsApproved();
  const path = usePathname();
  const router = useRouter();
  const open = approved || !user || ["/portal/registration", "/portal/profile"].includes(path);
  const cart = useCart(approved);
  useEffect(() => { if (!open) router.replace("/portal/registration"); }, [open, router]);
  const items: NavItem[] = approved ? (user?.customer?.customer_type === "technician" ? TECHNICIAN : RETAILER) : [{ label: "وضعیت ثبت‌نام", href: "/portal/registration", icon: FileText }];
  const count = cart.data?.lines.length ?? 0;
  return (
    <PanelShell kind="customer" items={items} header={approved && <div className="flex justify-end"><Button asChild variant="ghost" className="px-3"><Link href="/portal/cart"><ShoppingCart className="size-5!" />سبد خرید{count > 0 && <span className="nums rounded bg-orange px-1.5 text-xs font-bold text-navy-deep">{toFa(count)}</span>}</Link></Button></div>}>
      {open && children}
    </PanelShell>
  );
}
