"use client";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { FormDialog, type FormField } from "@/components/auto-form";
import { type Column, DataTable, type Filter } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Card, Details, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status, Tabs } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { FinanceSummary, Page, Schema } from "@/lib/api/types";
import { formatDate, formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { checkRegistration, registrationFields } from "../register-form";
import { Crud } from "./crud";
import { OrdersTable } from "./orders";
import { CUSTOMER_TYPES, SOURCES } from "./sources";

type Customer = Schema["Customer"];
const CUSTOMER_STATUS = [["pending", "در انتظار تأیید"], ["active", "فعال"], ["rejected", "ردشده"], ["suspended", "مسدود"]] as const;
const useProvinces = () => useQuery({ queryKey: ["provinces"], queryFn: () => api<Schema["Province"][]>("public/provinces/"), staleTime: Infinity }).data ?? [];

export function Customers({ type }: { type?: "credit" | "cash" }) {
  const { can } = useSession();
  const provinces = useProvinces();
  const [creating, setCreating] = useState(false);
  const columns: Column<Customer>[] = [
    { key: "name", header: "مشتری", primary: true, sort: "business_name", cell: (c) => c.business_name }, { key: "code", header: "کد", cell: (c) => <Ltr>{c.code}</Ltr> }, { key: "person", header: "مسئول", cell: (c) => c.full_name }, { key: "mobile", header: "موبایل", cell: (c) => <Ltr>{c.mobile}</Ltr> },
    ...(type ? [] : [{ key: "type", header: "نوع", cell: (c: Customer) => c.customer_type_display || "تعیین‌نشده" }]), { key: "place", header: "شهر", cell: (c) => `${c.province_name}، ${c.city}`, hideOnMobile: true }, { key: "rep", header: "کارشناس", cell: (c) => c.sales_rep_name || "-", hideOnMobile: true }, { key: "status", header: "وضعیت", cell: (c) => <Status value={c.status} label={c.status_display} /> },
  ];
  const filters: Filter[] = [{ name: "status", label: "وضعیت", type: "select", options: CUSTOMER_STATUS }, ...(type ? [] : [{ name: "customer_type", label: "نوع", type: "select", options: CUSTOMER_TYPES } as Filter]), { name: "province", label: "استان", type: "select", options: provinces.map((p) => [String(p.id), p.name] as const) }];
  return (
    <>
      <PageHeader title={type === "credit" ? "مشتریان اعتباری" : type === "cash" ? "مشتریان نقدی" : "مشتریان"}>{can("customers.create") && <Button onClick={() => setCreating(true)}><Plus />مشتری جدید</Button>}</PageHeader>
      <DataTable endpoint="admin/customers/" key={type ?? "all"} params={type ? { customer_type: type } : undefined} columns={columns} filters={filters} href={(c) => `/admin/customers/${c.id}`} search="نام، کد یا موبایل" />
      {creating && <FormDialog open onClose={() => setCreating(false)} title="مشتری جدید" description="درخواست ثبت‌نام ساخته می‌شود. نقدی یا اعتباری بودن را هنگام تأیید تعیین می‌کنید." path="admin/customers/" success="مشتری ثبت شد." fields={registrationFields(provinces).filter((f) => f.type !== "file" && f.name !== "password2" && f.name !== "accept").map((f) => (f.name === "password" ? { ...f, hint: "رمز موقت؛ مشتری می‌تواند آن را عوض کند." } : f))} check={checkRegistration} />}
    </>
  );
}

export function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const { money } = useMoney();
  const provinces = useProvinces();
  const [tab, setTab] = useState<"orders" | "docs" | "prices">("orders");
  const [editing, setEditing] = useState(false);
  const finance = can("finance.view");
  const { data: c, error, refetch } = useQuery({ queryKey: ["customer", id], queryFn: () => api<Customer>(`admin/customers/${id}/`) });
  const account = useQuery({ queryKey: ["customer-account", id], queryFn: async () => { const page = await api<Page<{ id: number }>>("admin/accounts/", { params: { customer: id } }); return page.results[0] ? api<Schema["Account"] & { credit: FinanceSummary }>(`admin/accounts/${page.results[0].id}/`) : null; }, enabled: finance });
  const docs = useQuery({ queryKey: ["customer-docs", id], queryFn: () => api<Page<Schema["CustomerDocument"]> | Schema["CustomerDocument"][]>(`admin/customers/${id}/documents/`), enabled: tab === "docs" });
  const status = useAction((body: { status: string; reason?: string }) => api(`admin/customers/${id}/`, { method: "PATCH", body }), { success: "وضعیت مشتری عوض شد." });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!c) return <PageSkeleton />;
  const files = Array.isArray(docs.data) ? docs.data : docs.data?.results;
  const fields: FormField[] = [
    ...(c.status === "active" ? [{ name: "customer_type", label: "نوع مشتری", type: "select", required: true, options: CUSTOMER_TYPES, wide: true, hint: "قیمت و دسترسی پنل مشتری با همین عوض می‌شود. مشتری اعتباری فقط بعد از تسویه نقدی می‌شود." } as FormField] : []),
    { name: "full_name", label: "نام و نام خانوادگی", required: true }, { name: "business_name", label: "نام فروشگاه یا تعمیرگاه", required: true }, { name: "activity_type", label: "نوع فعالیت", required: true }, { name: "national_id", label: "کد ملی", required: true, ltr: true }, { name: "province", label: "استان", type: "select", required: true, options: provinces.map((p) => [String(p.id), p.name] as const) }, { name: "city", label: "شهر", required: true },
    { name: "address", label: "نشانی", type: "textarea", required: true }, { name: "postal_code", label: "کد پستی", ltr: true }, { name: "phone", label: "تلفن ثابت", ltr: true }, { name: "email", label: "ایمیل", type: "email" },
    ...(can("employees.manage") ? [{ name: "sales_rep", label: "کارشناس فروش", type: "remote", source: SOURCES.employeeUser, initialLabel: c.sales_rep_name ?? undefined } as FormField] : []), { name: "notes", label: "یادداشت داخلی", type: "textarea" },
  ];
  return (
    <>
      <PageHeader crumbs={[{ label: "مشتریان", href: "/admin/customers" }, { label: c.code }]} title={<>{c.business_name}<Status value={c.status} label={c.status_display} /></>} description={`${c.customer_type ? `مشتری ${c.customer_type_display}` : "نوع مشتری تعیین نشده"}، ثبت در ${formatDate(c.created_at)}`}>
        {can("orders.create") && c.status === "active" && <Button asChild><Link href={`/admin/orders/new?customer=${c.id}`}>ثبت سفارش</Link></Button>}
        {can("customers.update") && <Button variant="outline" onClick={() => setEditing(true)}><Pencil />ویرایش</Button>}
        {can("customers.update") && c.status === "active" && <ConfirmButton variant="dangerOutline" title="مسدود کردن مشتری" description="این مشتری دیگر نمی‌تواند سفارش بدهد یا وارد پنل شود." reason="required" reasonLabel="دلیل" confirmLabel="مسدود کردن" danger onConfirm={(reason) => status.mutateAsync({ status: "suspended", reason })}>مسدود کردن</ConfirmButton>}
        {can("customers.update") && c.status === "suspended" && <Button loading={status.isPending} onClick={() => status.mutate({ status: "active" })}>فعال کردن</Button>}
      </PageHeader>
      <div className="grid gap-4">
        {finance && account.data && c.customer_type === "credit" && <StatGrid><Stat label="ماندهٔ حساب" value={money(account.data.credit.balance)} href={`/admin/finance/accounts/${account.data.id}`} tone={Number(account.data.credit.balance) > 0 ? "wait" : undefined} /><Stat label="سقف اعتبار" value={money(account.data.credit.credit_limit)} /><Stat label="اعتبار باقی‌مانده" value={money(account.data.credit.available_credit)} /><Stat label="چک‌های وصول‌نشده" value={money(account.data.credit.outstanding_checks)} /></StatGrid>}
        <Card title="مشخصات"><Details className="lg:grid-cols-4" items={[["مسئول", c.full_name], ["موبایل", <Ltr key="m">{c.mobile}</Ltr>], ["تلفن", c.phone && <Ltr>{c.phone}</Ltr>], ["ایمیل", c.email], ["کد ملی", <Ltr key="n">{c.national_id}</Ltr>], ["نوع فعالیت", c.activity_type], ["کارشناس فروش", c.sales_rep_name], ["کد پستی", c.postal_code && <Ltr>{c.postal_code}</Ltr>], ["نشانی", `${c.province_name}، ${c.city}، ${c.address}`], ["یادداشت داخلی", c.notes]]} /></Card>
        <div><Tabs value={tab} onChange={setTab} items={[{ value: "orders", label: "سفارش‌ها" }, { value: "docs", label: "مدارک" }, ...(can("prices.view") ? [{ value: "prices" as const, label: "قیمت‌های اختصاصی" }] : [])]} />
          {tab === "orders" && (can("orders.view") ? <OrdersTable params={{ customer: id }} /> : <Card><Empty title="مجوز دیدن سفارش‌ها را ندارید" /></Card>)}
          {tab === "docs" && <Card flush>{docs.error ? <ErrorState error={docs.error} /> : !files ? <Empty title="در حال بارگذاری…" /> : files.length ? <Documents files={files} /> : <Empty title="مدرکی ثبت نشده است" />}</Card>}
          {tab === "prices" && <CustomerPrices customer={c.id} />}</div>
      </div>
      {editing && <FormDialog open onClose={() => setEditing(false)} title="ویرایش مشتری" path={`admin/customers/${id}/`} method="PATCH" fields={fields} initial={c} />}
    </>
  );
}
const Documents = ({ files }: { files: Schema["CustomerDocument"][] }) => <ul className="divide-y">{files.map((d) => <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span>{d.kind_display}<span className="block text-xs text-muted">{d.name}، {formatDate(d.created_at)}</span></span><a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-title underline underline-offset-4">دیدن فایل</a></li>)}</ul>;

export function CustomerPrices({ customer }: { customer?: number }) {
  const { money } = useMoney();
  const columns: Column<Schema["CustomerPrice"]>[] = [
    { key: "product", header: "کالا", primary: true, cell: (p) => <>{p.product_name}<Ltr className="block text-xs text-muted">{p.product_sku}</Ltr></> }, ...(customer ? [] : [{ key: "customer", header: "مشتری", cell: (p: Schema["CustomerPrice"]) => p.customer_name }]),
    { key: "until", header: "اعتبار تا", cell: (p) => (p.valid_until ? formatDate(p.valid_until) : "بدون پایان") }, { key: "amount", header: "قیمت", end: true, cell: (p) => money(p.amount) },
  ];
  return <Crud<Schema["CustomerPrice"]> title="قیمت‌های اختصاصی" description="این قیمت بر قیمت گروه مشتری مقدم است." noun="قیمت" endpoint="admin/customer-prices/" need="prices.update" embedded={Boolean(customer)} params={customer ? { customer } : undefined} columns={columns} name={(p) => p.product_name} search="کالا یا مشتری"
    transform={customer ? (b) => ({ ...b, customer }) : undefined}
    fields={(row) => [{ name: "product", label: "کالا", type: "remote", required: true, source: SOURCES.product, initialLabel: row?.product_name }, ...(customer ? [] : [{ name: "customer", label: "مشتری", type: "remote", required: true, source: SOURCES.activeCustomer, initialLabel: row?.customer_name } as FormField]), { name: "amount", label: "قیمت", type: "money", required: true, min: 1 }, { name: "valid_until", label: "اعتبار تا", type: "date" }]} />;
}

type Registration = Omit<Schema["Registration"], "history"> & { history: Schema["History"][] };
const REG_STATUS = [["pending", "در انتظار بررسی"], ["under_review", "در حال بررسی"], ["approved", "تأییدشده"], ["rejected", "ردشده"], ["suspended", "معلق"]] as const;
export function Registrations() {
  const columns: Column<Schema["Registration"]>[] = [
    { key: "name", header: "متقاضی", primary: true, cell: (r) => r.customer.business_name }, { key: "person", header: "مسئول", cell: (r) => r.customer.full_name }, { key: "mobile", header: "موبایل", cell: (r) => <Ltr>{r.customer.mobile}</Ltr> }, { key: "type", header: "نوع مشتری", cell: (r) => r.customer.customer_type_display || "تعیین‌نشده" }, { key: "place", header: "شهر", cell: (r) => `${r.customer.province_name}، ${r.customer.city}` },
    { key: "date", header: "تاریخ", sort: "created_at", cell: (r) => formatDate(r.created_at) }, { key: "status", header: "وضعیت", cell: (r) => <Status value={r.status} label={r.status_display} /> },
  ];
  return <><PageHeader title="درخواست‌های ثبت‌نام" /><DataTable endpoint="admin/registrations/" columns={columns} href={(r) => `/admin/registrations/${r.id}`} search="نام، کد یا موبایل" empty="درخواستی نرسیده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: REG_STATUS }, { name: "customer__customer_type", label: "نوع مشتری", type: "select", options: CUSTOMER_TYPES }]} /></>;
}
export function RegistrationPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const [approving, setApproving] = useState(false);
  const { data: r, error, refetch } = useQuery({ queryKey: ["registration", id], queryFn: () => api<Registration>(`admin/registrations/${id}/`) });
  const set = useAction((body: { status: string; note?: string }) => api(`admin/registrations/${id}/status/`, { method: "POST", body }), { success: "وضعیت درخواست ثبت شد." });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!r) return <PageSkeleton />;
  const c = r.customer, open = r.status === "pending" || r.status === "under_review";
  return (
    <>
      <PageHeader crumbs={[{ label: "درخواست‌های ثبت‌نام", href: "/admin/registrations" }, { label: c.code }]} title={<>{c.business_name}<Status value={r.status} label={r.status_display} /></>} description={c.customer_type ? `مشتری ${c.customer_type_display}` : "نقدی یا اعتباری بودن را هنگام تأیید تعیین کنید."}>
        {r.status !== "approved" && <Button onClick={() => setApproving(true)}>تأیید و فعال‌سازی</Button>}
        {r.status === "pending" && <Button variant="outline" loading={set.isPending} onClick={() => set.mutate({ status: "under_review" })}>شروع بررسی</Button>}
        {open && <ConfirmButton variant="dangerOutline" title="رد درخواست" description="دلیل برای متقاضی نمایش داده می‌شود." reason="required" reasonLabel="دلیل رد" confirmLabel="رد درخواست" danger onConfirm={(note) => set.mutateAsync({ status: "rejected", note })}>رد درخواست</ConfirmButton>}
        {r.status === "approved" && <ConfirmButton variant="dangerOutline" title="تعلیق مشتری" reason="required" reasonLabel="دلیل تعلیق" confirmLabel="تعلیق" danger onConfirm={(note) => set.mutateAsync({ status: "suspended", note })}>تعلیق</ConfirmButton>}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div className="grid gap-4"><Card title="مشخصات"><Details items={[["مسئول", c.full_name], ["موبایل", <Ltr key="m">{c.mobile}</Ltr>], ["کد ملی", <Ltr key="n">{c.national_id}</Ltr>], ["نوع فعالیت", c.activity_type], ["تلفن", c.phone], ["ایمیل", c.email], ["نشانی", `${c.province_name}، ${c.city}، ${c.address}`], ["کد پستی", c.postal_code], ["توضیح متقاضی", r.description]]} /></Card>
          <Card title="مدارک" flush>{r.documents.length ? <Documents files={r.documents} /> : <Empty title="مدرکی نفرستاده است" />}</Card></div>
        <Card title="تاریخچه"><ol className="grid gap-4 text-sm">{r.history.map((h) => <li key={h.id} className="border-s-2 border-line ps-4"><p className="font-medium text-title">{h.to_status_display}</p>{h.note && <p>{h.note}</p>}<p className="text-xs text-muted">{formatDateTime(h.created_at)}{h.user_name && `، ${h.user_name}`}</p></li>)}</ol></Card>
      </div>
      {approving && <FormDialog open onClose={() => setApproving(false)} title="تأیید و فعال‌سازی" description="قیمت‌ها و امکانات پنل مشتری از همین انتخاب تعیین می‌شود." path={`admin/registrations/${id}/status/`} submitLabel="تأیید" success="حساب مشتری فعال شد." extra={{ status: "approved" }} initial={{ customer_type: c.customer_type }} fields={[{ name: "customer_type", label: "نوع مشتری", type: "select", required: true, options: CUSTOMER_TYPES, hint: "نقدی: پرداخت پیش از ارسال. اعتباری: خرید تا سقف اعتبار، با چک و صورتحساب." }, ...(can("credits.manage") ? [{ name: "credit_limit", label: "سقف اعتبار", type: "money", showIf: (v) => v.customer_type === "credit", hint: "خالی بماند، بعداً از بخش مالی تعیین می‌شود." } as FormField] : []), { name: "note", label: "پیام برای مشتری", type: "textarea" }]} />}
    </>
  );
}
