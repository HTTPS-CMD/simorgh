import type { RemoteSource } from "@/components/ui/controls";

const make = (path: string, label: string, note?: (r: Record<string, unknown>) => string, params?: RemoteSource["params"]): RemoteSource => ({ path, params, label: (r) => String(r[label] ?? ""), note });
/** Searchable lists used in forms and filters. */
export const SOURCES = {
  customer: make("admin/customers/", "business_name", (r) => `${r.code}، ${r.full_name}`),
  activeCustomer: make("admin/customers/", "business_name", (r) => `${r.code}، ${r.customer_type_display}`, { status: "active" }),
  product: make("admin/products/", "name", (r) => `${r.sku}، ${r.brand_name}`),
  brand: make("admin/brands/", "name"),
  category: make("admin/categories/", "name", (r) => String(r.parent_name ?? "دستهٔ اصلی")),
  parentCategory: make("admin/categories/", "name", undefined, { parent__isnull: true }),
  manufacturer: make("admin/manufacturers/", "name"),
  vehicle: make("admin/vehicles/", "name", (r) => String(r.manufacturer_name)),
  warehouse: make("admin/warehouses/", "name", (r) => String(r.code)),
  employee: make("admin/employees/", "full_name", (r) => String(r.role_name ?? "")),
  employeeUser: { ...make("admin/employees/", "full_name", (r) => String(r.role_name ?? "")), valueKey: "user" },
  department: make("admin/departments/", "name"),
  staffRole: make("admin/roles/", "name", undefined, { kind: "staff" }),
  order: make("admin/orders/", "number", (r) => `${r.customer_name}، ${r.status_display}`),
  bankAccount: make("admin/bank-accounts/", "title", (r) => String(r.bank_name)),
  account: make("admin/chart-of-accounts/", "name", (r) => String(r.code), { is_active: true }),
  accountCode: { ...make("admin/chart-of-accounts/", "name", (r) => String(r.code), { is_active: true }), valueKey: "code" },
} satisfies Record<string, RemoteSource>;
export const CUSTOMER_TYPES = [["cash", "نقدی"], ["credit", "اعتباری"]] as const;
export const YES_NO = [["true", "بله"], ["false", "خیر"]] as const;
/** Goods of a supplier's price list have no counted stock. */
export const SUPPLY = [["available", "موجود، بدون شمارش"], ["unavailable", "ناموجود"], ["stock", "بر اساس موجودی انبار"]] as const;
export const ACTIVE = [["true", "فعال"], ["false", "غیرفعال"]] as const;
/** A date picked in the form means midnight in Tehran (or the end of that day). */
export const tehranStart = (iso: unknown) => (iso ? `${iso}T00:00:00+03:30` : null);
export const tehranEnd = (iso: unknown) => (iso ? `${iso}T23:59:59+03:30` : null);
export const tehranDate = (value?: string | null) => (value ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date(value)) : "");
