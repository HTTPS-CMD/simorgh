"use client";
import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { AutoForm, FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable, type Filter } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Badge, Card, Ltr, PageHeader, Status, Tabs } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useSession } from "@/lib/session";
import { Crud } from "./crud";
import { SOURCES } from "./sources";

const MOVEMENTS = [["receipt", "ورود"], ["issue", "خروج"], ["adjustment", "اصلاح"], ["reserve", "رزرو"], ["release", "آزادسازی رزرو"], ["shipment", "حوالهٔ خروج سفارش"], ["return", "برگشت از فروش"], ["sync", "همگام‌سازی"]] as const;
const product: Filter = { name: "product", label: "کالا", type: "remote", source: SOURCES.product }, warehouse: Filter = { name: "warehouse", label: "انبار", type: "remote", source: SOURCES.warehouse };
const item = { key: "product", header: "کالا", primary: true, cell: (r: { product_name: string; sku: string }) => <>{r.product_name}<Ltr className="block text-xs text-muted">{r.sku}</Ltr></> };

export function InventoryPage() {
  const { can } = useSession();
  const [editing, setEditing] = useState<Schema["Inventory"] | null>(null);
  const columns: Column<Schema["Inventory"]>[] = [item, { key: "brand", header: "برند", cell: (i) => i.brand_name, hideOnMobile: true }, { key: "warehouse", header: "انبار", cell: (i) => i.warehouse_name }, { key: "physical", header: "فیزیکی", sort: "physical", end: true, cell: (i) => formatNumber(i.physical) }, { key: "reserved", header: "رزروشده", sort: "reserved", end: true, cell: (i) => formatNumber(i.reserved) },
    { key: "safety", header: "ذخیرهٔ اطمینان", end: true, cell: (i) => formatNumber(i.safety_stock), hideOnMobile: true }, { key: "available", header: "قابل فروش", end: true, cell: (i) => <strong className={i.available <= 0 ? "text-bad" : "text-title"}>{formatNumber(i.available)}</strong> }, { key: "low", header: "هشدار", cell: (i) => (i.available <= 0 ? <Badge tone="bad">ناموجود</Badge> : i.is_low ? <Badge tone="wait">کم‌موجود</Badge> : "-") }];
  return (
    <>
      <PageHeader title="موجودی انبار" description="قابل فروش یعنی موجودی فیزیکی منهای رزروشده و ذخیرهٔ اطمینان." />
      <DataTable endpoint="admin/inventory/" columns={columns} filters={[product, warehouse, { name: "product__brand", label: "برند", type: "remote", source: SOURCES.brand }, { name: "product__category", label: "دسته", type: "remote", source: SOURCES.category }]} search="نام یا کد کالا" empty="موجودی ثبت نشده است" actions={can("inventory.settings") ? (i) => <Button variant="ghost" size="iconSm" aria-label={`حد هشدار ${i.product_name}`} onClick={() => setEditing(i)}><SlidersHorizontal /></Button> : undefined} />
      {editing && <FormDialog open onClose={() => setEditing(null)} title={editing.product_name} path={`admin/inventory/${editing.id}/`} method="PATCH" initial={editing} fields={[{ name: "low_stock_threshold", label: "حد هشدار کم‌موجودی", type: "number", required: true, hint: "صفر یعنی بدون هشدار." }, { name: "safety_stock", label: "ذخیرهٔ اطمینان", type: "number", required: true, hint: "این تعداد فروخته نمی‌شود." }]} />}
    </>
  );
}

const MODES = {
  receive: { label: "ورود کالا", need: "inventory.receive", quantity: "تعداد ورودی", note: "برای نمونه شمارهٔ فاکتور خرید", success: "ورود کالا ثبت شد." },
  issue: { label: "خروج کالا", need: "inventory.issue", quantity: "تعداد خروجی", note: "برای نمونه ضایعات یا مصرف داخلی", success: "خروج کالا ثبت شد." },
  adjust: { label: "اصلاح موجودی", need: "inventory.adjust", quantity: "موجودی شمارش‌شده", note: "برای نمونه انبارگردانی", success: "موجودی اصلاح شد." },
} as const;
export function StockOperation({ receive }: { receive?: boolean }) {
  const { can } = useSession();
  const modes = (receive ? ["receive"] : ["issue", "adjust"] as const).filter((m) => can(MODES[m as keyof typeof MODES].need)) as (keyof typeof MODES)[];
  const [mode, setMode] = useState(modes[0]);
  const [round, setRound] = useState(0);
  const m = MODES[mode];
  const run = useAction((body: unknown) => api(`admin/inventory/${mode}/`, { method: "POST", body }), { success: m.success, onDone: () => setRound((n) => n + 1), quiet: true });
  const fields: FormField[] = [
    { name: "product", label: "کالا", type: "remote", required: true, source: SOURCES.product }, { name: "warehouse", label: "انبار", type: "remote", required: true, source: SOURCES.warehouse }, { name: "quantity", label: m.quantity, type: "number", required: true, min: mode === "adjust" ? 0 : 1 },
    ...(mode === "receive" ? [{ name: "unit_cost", label: "بهای خرید هر واحد", type: "money", hint: "برای بهای تمام‌شده و سند حسابداری لازم است." } as FormField] : []), { name: "description", label: "شرح", type: "textarea", required: mode !== "receive", hint: m.note },
  ];
  return (
    <>
      <PageHeader title={receive ? "ورود کالا" : "خروج و اصلاح موجودی"} crumbs={[{ label: "انبار", href: "/admin/inventory" }, { label: m.label }]} description={receive ? undefined : "خروج کالای سفارش‌ها خودکار هنگام ثبت ارسال انجام می‌شود و اینجا ثبت نمی‌شود."} />
      {modes.length > 1 && <Tabs value={mode} onChange={setMode} items={modes.map((x) => ({ value: x, label: MODES[x].label }))} />}
      <Card className="mb-6"><AutoForm key={`${mode}${round}`} fields={fields} submitLabel={`ثبت ${m.label}`} onSubmit={async (v) => run.mutateAsync({ product: Number(v.product), warehouse: Number(v.warehouse), quantity: Number(v.quantity), description: v.description, unit_cost: v.unit_cost || null })} /></Card>
      {can("inventory.view") && <><h2 className="mb-3 text-lg">آخرین ثبت‌ها</h2><MovementTable key={mode} params={{ movement_type: mode === "receive" ? "receipt" : mode === "issue" ? "issue" : "adjustment" }} /></>}
    </>
  );
}
function MovementTable({ params }: { params?: Record<string, string> }) {
  const signed = (n: number) => <span dir="ltr" className={n < 0 ? "text-bad" : "text-ok"}>{n > 0 ? "+" : n < 0 ? "−" : ""}{formatNumber(Math.abs(n))}</span>;
  const columns: Column<Schema["Movement"]>[] = [item, { key: "date", header: "زمان", sort: "created_at", cell: (m) => formatDateTime(m.created_at) }, { key: "type", header: "نوع", cell: (m) => m.movement_type_display }, { key: "quantity", header: "تعداد", end: true, cell: (m) => signed(m.quantity) }, { key: "after", header: "فیزیکی پس از ثبت", end: true, cell: (m) => formatNumber(m.physical_after) }, { key: "reserved", header: "رزرو پس از ثبت", end: true, cell: (m) => formatNumber(m.reserved_after), hideOnMobile: true }, { key: "reference", header: "مرجع", cell: (m) => <Ltr>{m.reference}</Ltr> }, { key: "user", header: "کاربر و شرح", cell: (m) => <>{m.employee_name || "سیستم"}{m.description && <span className="block text-xs text-muted">{m.description}</span>}</>, hideOnMobile: true }];
  return <DataTable endpoint="admin/stock-movements/" params={params} columns={columns} search="کالا یا شماره مرجع" empty="گردشی ثبت نشده است" filters={[product, warehouse, ...(params ? [] : [{ name: "movement_type", label: "نوع", type: "select", options: MOVEMENTS } as Filter]), { name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }]} />;
}
export const Movements = () => <><PageHeader title="تاریخچهٔ گردش انبار" /><MovementTable /></>;
export function Reservations() {
  const columns: Column<Schema["Reservation"]>[] = [item, { key: "order", header: "سفارش", cell: (r) => <a href={`/admin/orders/${r.order}`} className="hover:underline"><Ltr>{r.order_number}</Ltr></a> }, { key: "customer", header: "مشتری", cell: (r) => r.customer_name }, { key: "warehouse", header: "انبار", cell: (r) => r.warehouse_name }, { key: "date", header: "زمان", cell: (r) => formatDateTime(r.created_at) }, { key: "status", header: "وضعیت", cell: (r) => <Status value={r.status === "active" ? "ready" : r.status === "consumed" ? "consumed" : "off"} label={r.status_display} /> }, { key: "quantity", header: "تعداد", end: true, cell: (r) => formatNumber(r.quantity) }];
  return <><PageHeader title="رزروهای انبار" /><DataTable endpoint="admin/reservations/" columns={columns} search="سفارش یا کالا" empty="رزروی نیست" filters={[{ name: "status", label: "وضعیت", type: "select", options: [["active", "فعال"], ["released", "آزادشده"], ["consumed", "خارج‌شده"]] }, product, warehouse]} /></>;
}
export const Warehouses = () => <Crud<Schema["Warehouse"]> title="انبارها" noun="انبار" endpoint="admin/warehouses/" need="inventory.settings" name={(w) => w.name} initial={{ is_active: true }} columns={[{ key: "name", header: "انبار", primary: true, cell: (w) => <>{w.name} {w.is_default && <Badge tone="info">پیش‌فرض</Badge>}</> }, { key: "code", header: "کد", cell: (w) => <Ltr>{w.code}</Ltr> }, { key: "address", header: "نشانی", cell: (w) => w.address || "-" }, { key: "active", header: "وضعیت", cell: (w) => (w.is_active ? "فعال" : "غیرفعال") }]} fields={[{ name: "name", label: "نام انبار", required: true }, { name: "code", label: "کد", required: true, ltr: true }, { name: "address", label: "نشانی", type: "textarea" }, { name: "is_default", label: "انبار پیش‌فرض فروش", type: "checkbox" }, { name: "is_active", label: "فعال", type: "checkbox" }]} />;
