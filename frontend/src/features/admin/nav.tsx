"use client";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, Bell, Boxes, Building2, Calculator, Car, ChartColumn, FileText, History, Images, LayoutDashboard, Link2, Package, Palette, SearchCheck, Settings, ShieldCheck, Tags, UserCog, Users, Warehouse } from "lucide-react";
import { type NavItem, PanelShell } from "@/components/panel/shell";
import { api } from "@/lib/api/client";
import { useSession } from "@/lib/session";
import { ORDER_STATUS } from "../order-parts";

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
  const { data: d } = useStaffDashboard();
  const by = d?.orders?.by_status ?? {}, order = "/admin/orders";
  const items: NavItem[] = [
    { label: "داشبورد", href: "/admin", icon: LayoutDashboard },
    { label: "مشتریان", icon: Users, badge: d?.registrations?.pending, children: [
      { label: "همهٔ مشتریان", href: "/admin/customers", need: ["customers.view"] }, { label: "فروشندگان", href: "/admin/customers/retailers", need: ["customers.view"] }, { label: "تعمیرکاران", href: "/admin/customers/technicians", need: ["customers.view"] },
      { label: "درخواست‌های ثبت‌نام", href: "/admin/registrations", need: ["registrations.review"], badge: d?.registrations?.pending }, { label: "پیام‌های تماس", href: "/admin/messages", need: ["contact.view"] }] },
    { label: "کارمندان", href: "/admin/employees", icon: UserCog, need: ["employees.manage"] },
    { label: "محصولات", icon: Package, children: [
      { label: "فهرست محصولات", href: "/admin/products", need: ["products.view"] }, { label: "افزودن محصول", href: "/admin/products/new", need: ["products.create"] }, { label: "ورود و خروجی اکسل", href: "/admin/products/import", need: ["products.import"] }, { label: "قیمت‌های اختصاصی", href: "/admin/products/customer-prices", need: ["prices.view"] }] },
    { label: "برندها", href: "/admin/brands", icon: Tags, need: ["products.view"] },
    { label: "دسته‌بندی‌ها", href: "/admin/categories", icon: Boxes, need: ["products.view"] },
    { label: "خودروها", href: "/admin/vehicles", icon: Car, need: ["products.view"] },
    { label: "انبار", icon: Warehouse, children: [
      { label: "موجودی", href: "/admin/inventory", need: ["inventory.view"] }, { label: "ورود کالا", href: "/admin/inventory/receive", need: ["inventory.receive"] }, { label: "خروج و اصلاح", href: "/admin/inventory/issue", need: ["inventory.issue", "inventory.adjust"] }, { label: "رزروها", href: "/admin/inventory/reservations", need: ["inventory.view"] }, { label: "تاریخچهٔ گردش", href: "/admin/inventory/movements", need: ["inventory.view"] }, { label: "انبارها", href: "/admin/inventory/warehouses", need: ["inventory.settings"] }] },
    { label: "سفارشات", icon: Boxes, badge: by.pending_review, children: [
      { label: "همهٔ سفارش‌ها", href: order, need: ["orders.view"] }, { label: "ثبت سفارش", href: `${order}/new`, need: ["orders.create"] },
      ...ORDER_STATUS.filter(([s]) => s !== "draft" && s !== "approved").map(([s, label]) => ({ label, href: `${order}/status/${s}`, need: ["orders.view"], badge: ["pending_review", "awaiting_payment", "preparing", "ready"].includes(s) ? by[s] : undefined })),
      { label: "درخواست‌های تغییر", href: "/admin/change-requests", need: ["orders.view"], badge: d?.orders?.pending_changes }] },
    { label: "حسابداری", icon: Calculator, badge: d?.finance?.pending_payments, children: [
      { label: "داشبورد مالی", href: "/admin/finance", need: ["finance.view"] }, { label: "حساب مشتریان", href: "/admin/finance/accounts", need: ["finance.view", "credits.view"] },
      { label: "دریافت‌ها", href: "/admin/finance/payments", need: ["payments.view"], badge: d?.finance?.pending_payments }, { label: "پرداخت‌ها", href: "/admin/finance/disbursements", need: ["payments.view"] },
      { label: "اعتبارها", href: "/admin/finance/credits", need: ["credits.view"], badge: d?.finance?.credit_requests }, { label: "چک‌ها", href: "/admin/finance/checks", need: ["checks.view"], badge: d?.finance?.checks_overdue }, { label: "تراکنش‌های بانکی", href: "/admin/finance/bank", need: ["bank.view"] },
      { label: "دفتر حساب", href: "/admin/finance/ledger", need: ["accounting.view"] }, { label: "اسناد حسابداری", href: "/admin/finance/journal", need: ["accounting.view"] }, { label: "سرفصل‌ها و دوره‌ها", href: "/admin/finance/chart", need: ["accounting.view"] }] },
    { label: "فاکتورها", href: "/admin/invoices", icon: FileText, need: ["invoices.view"] },
    { label: "جشنواره‌ها", href: "/admin/campaigns", icon: BadgePercent, need: ["campaigns.view"] },
    { label: "بنر و نوار اعلان", href: "/admin/site", icon: Images, need: ["content.manage"] },
    { label: "رنگ‌بندی", href: "/admin/theme", icon: Palette, need: ["theme.manage"] },
    { label: "سئو", href: "/admin/seo", icon: SearchCheck, need: ["seo.manage"] },
    { label: "گزارش‌ها", href: "/admin/reports", icon: ChartColumn, need: ["reports.sales", "reports.finance", "reports.inventory", "reports.employees"] },
    { label: "اطلاع‌رسانی و پیامک", href: "/admin/notifications", icon: Bell, need: ["notifications.manage"] },
    { label: "اتصال پارسیان", href: "/admin/integration", icon: Link2, need: ["integration.view"] },
    { label: "نقش‌ها و مجوزها", href: "/admin/roles", icon: ShieldCheck, need: ["roles.manage"] },
    { label: "گزارش فعالیت کاربران", href: "/admin/audit", icon: History, need: ["audit.view"] },
    { label: "تنظیمات", href: "/admin/settings", icon: Settings, need: ["settings.manage"] },
    { label: "دپارتمان‌ها", href: "/admin/departments", icon: Building2, need: ["employees.manage"] },
  ];
  return <PanelShell items={items}>{children}</PanelShell>;
}
