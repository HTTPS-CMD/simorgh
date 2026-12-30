"use client";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, Bell, Calculator, ChartColumn, ClipboardList, CreditCard, FileSpreadsheet, FileText, LayoutDashboard, Link2, Package, Palette, SearchCheck, Settings, UserCog, Users, Warehouse } from "lucide-react";
import { type NavItem, PanelShell } from "@/components/panel/shell";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/session";
import { ORDER_STATUS } from "../order-parts";
import { usePriceListMenu } from "../price-lists";

export type StaffDashboard = {
  orders?: { by_status: Record<string, number>; today: number; pending_changes: number; recent: { id: number; number: string; customer: string; status: string; status_display: string; total: string; created_at: string }[] };
  sales?: { series: { day: string; amount: string; orders: number }[]; total: string; previous_total: string; orders: number; brands: { name: string; amount: string }[] };
  registrations?: { pending: number };
  finance?: { receivable: string; received: string; paid_out: string; pending_payments: number; pending_amount: string; checks_outstanding: string; checks_overdue: number; credit_requests: number; checks_soon: { id: number; number: string; bank: string; customer: string; amount: string; due_date: string }[]; bank_total?: string };
  inventory?: { out: number; low: number; reserved: number; items: { id: number; sku: string; name: string; available: number; threshold: number }[] };
  integration?: { enabled: boolean; adapter: string; last_sync_at: string | null };
};
export const useStaffDashboard = () => {
  const { can } = useSession();
  return useQuery({ queryKey: ["staff-dashboard"], queryFn: () => api<StaffDashboard>("admin/dashboard/"), refetchInterval: 120_000, enabled: can("orders.view", "finance.view", "inventory.view", "products.view", "customers.view", "settings.manage") });
};

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: d } = useStaffDashboard(), { can } = useSession();
  const pay = useQuery({ queryKey: ["admin/transactions/", "counts"], queryFn: () => api<Record<string, number>>("admin/transactions/counts/"), refetchInterval: 120_000, enabled: can("payments.view") }).data?.awaiting_review;
  const lists = usePriceListMenu("/admin", ["products.view"]);
  const by = d?.orders?.by_status ?? {}, order = "/admin/orders";
  const items: NavItem[] = [
    { label: "داشبورد", href: "/admin", icon: LayoutDashboard },
    { label: "سفارش‌ها", icon: ClipboardList, group: true, badge: (by.pending_review ?? 0) + (d?.orders?.pending_changes ?? 0), children: [
      { label: "همهٔ سفارش‌ها", href: order, need: ["orders.view"] }, { label: "ثبت سفارش", href: `${order}/new`, need: ["orders.create"] },
      ...ORDER_STATUS.filter(([s]) => s !== "draft" && s !== "approved").map(([s, label]) => ({ label, href: `${order}/status/${s}`, need: ["orders.view"], badge: ["pending_review", "awaiting_payment", "preparing", "ready"].includes(s) ? by[s] : undefined })),
      { label: "درخواست‌های تغییر", href: "/admin/change-requests", need: ["orders.view"], badge: d?.orders?.pending_changes }] },
    { label: "مشتریان", icon: Users, badge: d?.registrations?.pending, children: [
      { label: "همهٔ مشتریان", href: "/admin/customers", need: ["customers.view"] }, { label: "مشتریان اعتباری", href: "/admin/customers/credit", need: ["customers.view"] }, { label: "مشتریان نقدی", href: "/admin/customers/cash", need: ["customers.view"] },
      { label: "درخواست‌های ثبت‌نام", href: "/admin/registrations", need: ["registrations.review"], badge: d?.registrations?.pending }, { label: "پیام‌های تماس", href: "/admin/messages", need: ["contact.view"] }] },
    { label: "محصولات", icon: Package, children: [
      { label: "فهرست محصولات", href: "/admin/products", need: ["products.view"] }, { label: "افزودن محصول", href: "/admin/products/new", need: ["products.create"] }, { label: "برندها", href: "/admin/brands", need: ["products.view"] }, { label: "دسته‌بندی‌ها", href: "/admin/categories", need: ["products.view"] },
      { label: "خودروها", href: "/admin/vehicles", need: ["products.view"] }, { label: "قیمت‌های اختصاصی", href: "/admin/products/customer-prices", need: ["prices.view"] }, { label: "ورود و خروجی اکسل", href: "/admin/products/import", need: ["products.import"] }] },
    { ...lists, icon: FileSpreadsheet, group: true },
    { label: "انبار", icon: Warehouse, children: [
      { label: "موجودی", href: "/admin/inventory", need: ["inventory.view"] }, { label: "ورود کالا", href: "/admin/inventory/receive", need: ["inventory.receive"] }, { label: "خروج و اصلاح", href: "/admin/inventory/issue", need: ["inventory.issue", "inventory.adjust"] }, { label: "رزروها", href: "/admin/inventory/reservations", need: ["inventory.view"] }, { label: "تاریخچهٔ گردش", href: "/admin/inventory/movements", need: ["inventory.view"] }, { label: "انبارها", href: "/admin/inventory/warehouses", need: ["inventory.settings"] }] },
    { label: "جشنواره‌ها", href: "/admin/campaigns", icon: BadgePercent, need: ["campaigns.view"] },
    { label: "پرداخت", icon: CreditCard, group: true, badge: pay, children: [
      { label: "روش‌های پرداخت", href: "/admin/payments", need: ["payments.settings"] }, { label: "کارت به کارت", href: "/admin/payments/cards", need: ["payments.settings"] },
      { label: "پی‌استار", href: "/admin/payments/paystar", need: ["payments.settings"] }, { label: "تراکنش‌ها", href: "/admin/payments/transactions", need: ["payments.view"], badge: pay }] },
    { label: "حسابداری", icon: Calculator, badge: d?.finance?.pending_payments, children: [
      { label: "داشبورد مالی", href: "/admin/finance", need: ["finance.view"] }, { label: "حساب مشتریان", href: "/admin/finance/accounts", need: ["finance.view", "credits.view"] },
      { label: "دریافت‌ها", href: "/admin/finance/payments", need: ["payments.view"], badge: d?.finance?.pending_payments }, { label: "پرداخت‌ها", href: "/admin/finance/disbursements", need: ["payments.view"] },
      { label: "اعتبارها", href: "/admin/finance/credits", need: ["credits.view"], badge: d?.finance?.credit_requests }, { label: "چک‌ها", href: "/admin/finance/checks", need: ["checks.view"], badge: d?.finance?.checks_overdue }, { label: "تراکنش‌های بانکی", href: "/admin/finance/bank", need: ["bank.view"] },
      { label: "دفتر حساب", href: "/admin/finance/ledger", need: ["accounting.view"] }, { label: "اسناد حسابداری", href: "/admin/finance/journal", need: ["accounting.view"] }, { label: "سرفصل‌ها و دوره‌ها", href: "/admin/finance/chart", need: ["accounting.view"] }] },
    { label: "فاکتورها", href: "/admin/invoices", icon: FileText, need: ["invoices.view"] },
    { label: "گزارش‌ها", href: "/admin/reports", icon: ChartColumn, need: ["reports.sales", "reports.finance", "reports.inventory", "reports.employees"] },
    { label: "ظاهر سایت", icon: Palette, group: true, children: [{ label: "بنر و نوار اعلان", href: "/admin/site", need: ["content.manage"] }, { label: "رنگ‌بندی", href: "/admin/theme", need: ["theme.manage"] }] },
    { label: "سئو", href: "/admin/seo", icon: SearchCheck, need: ["seo.manage"] },
    { label: "کاربران", icon: UserCog, group: true, children: [
      { label: "کارمندان", href: "/admin/employees", need: ["employees.manage"] }, { label: "دپارتمان‌ها", href: "/admin/departments", need: ["employees.manage"] }, { label: "نقش‌ها و مجوزها", href: "/admin/roles", need: ["roles.manage"] }, { label: "گزارش فعالیت", href: "/admin/audit", need: ["audit.view"] }] },
    { label: "پیامک و اعلان", href: "/admin/notifications", icon: Bell, need: ["notifications.manage"] },
    { label: "اتصال پارسیان", href: "/admin/integration", icon: Link2, need: ["integration.view"] },
    { label: "تنظیمات", href: "/admin/settings", icon: Settings, need: ["settings.manage"] },
  ];
  return <PanelShell items={items}>{children}</PanelShell>;
}
