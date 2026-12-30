import type { components } from "./schema";

/** Generated from the backend OpenAPI schema: `pnpm api:types`. */
export type Schema = components["schemas"];

export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type Session = Omit<Schema["Me"], "customer"> & {
  customer: { id: number; code: string; business_name: string; customer_type: string; status: string; registration_status: string } | null;
};
export type OrderEvent = { id: number; event: string; from_status: string; from_status_display: string; to_status: string; to_status_display: string; note: string; user_name?: string; created_at: string };
export type OrderInvoice = { id: number; number: string; type: string; type_display: string; status: string; total: string; issued_on: string };
type OrderExtra = { history: OrderEvent[]; invoices: OrderInvoice[] };
export type PortalOrder = Omit<Schema["PortalOrder"], keyof OrderExtra> & OrderExtra;
export type StaffOrder = Omit<Schema["StaffOrder"], keyof OrderExtra | "stock" | "credit" | "notes"> & OrderExtra & {
  stock: Record<string, number>;
  credit: { fits: boolean; limit: string; used: string; available: string };
  notes: { id: number; text: string; user_name: string; created_at: string }[];
};
export type Price = { list_price: string; unit_price: string; discount: string; campaign: string | null; tiers: { min_quantity: number; unit_price: string }[] };
export type PortalProduct = Omit<Schema["PortalProduct"], "price"> & { price: Price | null };
export type QuoteLine = {
  product: number; name: string; sku: string; unit: string; brand_name: string; category: number; image: string | null; quantity: number; min_order_quantity: number;
  available_quantity: number; supply?: string; problem: string | null; list_price: string; unit_price: string; line_total: string; campaign: string | null;
};
export type Quote = { lines: QuoteLine[]; subtotal: string; discount: string; tax_rate: string; tax: string; shipping: string; total: string; can_order: boolean; unknown_codes?: string[] };
export type CampaignCard = {
  id: number; title: string; description: string; image: string | null; starts_at: string; ends_at: string | null; min_order_amount: string; scope: string;
  brands: number[]; categories: number[]; scope_labels: string[]; rules: { kind: "percent" | "amount"; value: string; min_quantity: number }[];
};
export type FinanceSummary = {
  balance: string; debt: string; credit_limit: string; used_credit: string; available_credit: string; open_orders: string; outstanding_checks: string;
  total_debit: string; total_credit: string; opening_balance: string; approved_payments?: string;
};
export type InvoiceDetail = Omit<Schema["InvoiceDetail"], "company" | "customer_data" | "corrections"> & {
  company: Record<string, string>; customer_data: Record<string, string>; corrections: { id: number; number: string; type: string; total: string }[];
};
export type TaxonomyCategory = { id: number; name: string; slug: string; parent: number | null; description: string; image: string | null; product_count: number };
export type TaxonomyVehicle = {
  id: number; manufacturer: number; name: string; slug: string; brand: string; image: string | null; year_from: number | null; year_to: number | null; description: string; product_count: number;
};
export type Taxonomy = {
  brands: { id: number; name: string; slug: string; country: string; description: string; logo: string | null; product_count: number; in_price_menu: boolean; price_list_at: string | null }[];
  categories: TaxonomyCategory[];
  manufacturers: { id: number; name: string; slug: string; logo: string | null }[];
  vehicles: TaxonomyVehicle[];
};
export type PublicSettings = {
  "company.name": string; "company.legal_name": string; "company.phone": string; "company.mobile": string; "company.email": string; "company.address": string;
  "company.working_hours": string; "company.about": string; "company.logo": string | null; "distribution.provinces": string[]; "money.display_unit": "toman" | "rial";
};
export type Banner = {
  id: number; title: string; highlight: string; subtitle: string; button_label: string; link: string; image: string | null; mobile_image: string | null; image_only: boolean;
  theme: "blue" | "orange" | "light"; art: "none" | "disc" | "shock" | "plug" | "gears";
};
export type Notice = { id: number; text: string; link: string };
export type HomeContent = { hero: Banner[]; promo: Banner[]; notices: Notice[]; slide_seconds: number; notice_seconds: number };
