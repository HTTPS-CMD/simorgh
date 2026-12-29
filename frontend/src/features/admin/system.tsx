"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { fileId, FormDialog, type FormField, ImageInput } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { ClearCacheCard } from "./clear-cache";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, MoneyInput, NumberInput, PasswordInput, Select, Textarea } from "@/components/ui/controls";
import { Badge, Card, Details, ErrorState, Ltr, PageHeader, PageSkeleton, Status, Tabs } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime, toEn, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { SESSION_KEY } from "@/lib/session";
import { Crud } from "./crud";
import { SOURCES } from "./sources";

type Employee = Schema["Employee"];
type Permission = Schema["Permission"];
const usePermissions = () => useQuery({ queryKey: ["permissions"], queryFn: () => api<Permission[]>("admin/permissions/"), staleTime: Infinity });

function PermissionPicker({ value, onChange, fixed = [], portal }: { value: string[]; onChange: (v: string[]) => void; fixed?: string[]; portal?: boolean }) {
  const { data, error } = usePermissions();
  if (error) return <ErrorState error={error} />;
  const list = (data ?? []).filter((p) => p.code.startsWith("portal.") === Boolean(portal));
  return (
    <div className="grid gap-4 sm:grid-cols-2">{[...new Set(list.map((p) => p.module))].map((m) => {
      const group = list.filter((p) => p.module === m), codes = group.map((p) => p.code).filter((c) => !fixed.includes(c)), all = codes.every((c) => value.includes(c));
      return <fieldset key={m} className="rounded-lg border p-3"><legend className="px-1 text-sm font-bold text-title">{group[0].module_name}</legend>{codes.length > 1 && <button type="button" className="mb-1 text-xs text-muted underline underline-offset-4" onClick={() => onChange(all ? value.filter((v) => !codes.includes(v)) : [...new Set([...value, ...codes])])}>{all ? "برداشتن همه" : "انتخاب همه"}</button>}{group.map((p) => <Checkbox key={p.code} label={<>{p.name}{fixed.includes(p.code) && <span className="text-xs text-muted"> (از نقش)</span>}</>} disabled={fixed.includes(p.code)} checked={fixed.includes(p.code) || value.includes(p.code)} onChange={(e) => onChange(e.target.checked ? [...value, p.code] : value.filter((v) => v !== p.code))} />)}</fieldset>;
    })}</div>
  );
}

export function Employees() {
  const [editing, setEditing] = useState<Employee | "new" | null>(null);
  const [extra, setExtra] = useState<Employee | null>(null);
  const [reset, setReset] = useState<Employee | null>(null);
  const row = editing === "new" ? null : editing;
  const columns: Column<Employee>[] = [{ key: "name", header: "کارمند", primary: true, cell: (e) => e.full_name }, { key: "mobile", header: "موبایل", cell: (e) => <Ltr>{e.mobile}</Ltr> }, { key: "job", header: "سمت", cell: (e) => e.job_title || "-" }, { key: "dep", header: "دپارتمان", cell: (e) => e.department_name || "-" }, { key: "role", header: "نقش", cell: (e) => <>{e.role_name}{e.extra_permissions.length > 0 && <span className="block text-xs text-muted">و {toFa(e.extra_permissions.length)} مجوز مستقل</span>}</> }, { key: "last", header: "آخرین ورود", cell: (e) => formatDateTime(e.last_login), hideOnMobile: true }, { key: "active", header: "وضعیت", cell: (e) => (e.is_active ? <Badge tone="ok">فعال</Badge> : <Badge>غیرفعال</Badge>) }];
  const fields: FormField[] = [{ name: "full_name", label: "نام و نام خانوادگی", required: true }, ...(row ? [] : [{ name: "mobile", label: "موبایل (نام کاربری)", type: "mobile", required: true }, { name: "password", label: "رمز موقت", type: "password", required: true, min: 8, hint: "در نخستین ورود باید عوض شود." }] as FormField[]), { name: "role", label: "نقش", type: "remote", required: true, source: SOURCES.staffRole, initialLabel: row?.role_name ?? undefined }, { name: "department", label: "دپارتمان", type: "remote", source: SOURCES.department, initialLabel: row?.department_name ?? undefined }, { name: "job_title", label: "سمت" }, { name: "personnel_code", label: "کد پرسنلی", ltr: true }, { name: "email", label: "ایمیل", type: "email" }, ...(row ? [{ name: "is_active", label: "حساب فعال باشد", type: "checkbox" }] as FormField[] : [])];
  return (
    <>
      <PageHeader title="کارمندان"><Button onClick={() => setEditing("new")}><Plus />کارمند جدید</Button></PageHeader>
      <DataTable endpoint="admin/employees/" columns={columns} onRow={setEditing} search="نام، موبایل یا کد پرسنلی" filters={[{ name: "department", label: "دپارتمان", type: "remote", source: SOURCES.department }, { name: "user__user_roles__role", label: "نقش", type: "remote", source: SOURCES.staffRole }, { name: "user__is_active", label: "وضعیت", type: "select", options: [["true", "فعال"], ["false", "غیرفعال"]] }]}
        actions={(e) => <><Button variant="ghost" size="iconSm" aria-label={`ویرایش ${e.full_name}`} onClick={() => setEditing(e)}><Pencil /></Button><Button variant="ghost" size="sm" onClick={() => setExtra(e)}>مجوزها</Button><Button variant="ghost" size="iconSm" aria-label={`رمز تازه برای ${e.full_name}`} onClick={() => setReset(e)}><KeyRound /></Button></>} />
      {editing && <FormDialog open onClose={() => setEditing(null)} title={row ? `ویرایش ${row.full_name}` : "کارمند جدید"} path={row ? `admin/employees/${row.id}/` : "admin/employees/"} method={row ? "PATCH" : "POST"} fields={fields} initial={row ?? undefined} />}
      {reset && <FormDialog open onClose={() => setReset(null)} title={`رمز تازه برای ${reset.full_name}`} description="همهٔ نشست‌های فعال این کارمند بسته می‌شود." path={`admin/employees/${reset.id}/reset-password/`} success="رمز عوض شد." fields={[{ name: "password", label: "رمز موقت", type: "password", required: true, min: 8 }]} />}
      {extra && <ExtraPermissions employee={extra} onClose={() => setExtra(null)} />}
    </>
  );
}
function ExtraPermissions({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const [codes, setCodes] = useState<string[]>(employee.extra_permissions);
  const role = useQuery({ queryKey: ["roles", employee.role], queryFn: () => api<{ results: Schema["Role"][] }>("admin/roles/", { params: { kind: "staff", page_size: 100 } }).then((r) => r.results.find((x) => x.id === employee.role)) });
  const save = useAction(() => api(`admin/employees/${employee.id}/`, { method: "PATCH", body: { extra_permissions: codes } }), { success: "مجوزها ذخیره شد.", onDone: onClose });
  return <Dialog open onOpenChange={onClose} size="lg" title={`مجوزهای ${employee.full_name}`} description={`مجوزهای نقش «${employee.role_name}» ثابت است؛ مجوز مستقل را اینجا اضافه کنید.`}>{role.error ? <ErrorState error={role.error} /> : role.isPending ? <PageSkeleton /> : <PermissionPicker value={codes} onChange={setCodes} fixed={role.data?.permission_codes} />}<div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>انصراف</Button><Button loading={save.isPending} disabled={!role.data} onClick={() => save.mutate()}>ذخیره</Button></div></Dialog>;
}
export const Departments = () => <Crud<Schema["Department"]> title="دپارتمان‌ها" noun="دپارتمان" endpoint="admin/departments/" need="employees.manage" name={(d) => d.name} columns={[{ key: "name", header: "نام", primary: true, cell: (d) => d.name }, { key: "code", header: "کد", cell: (d) => <Ltr>{d.code}</Ltr> }]} fields={[{ name: "name", label: "نام", required: true }, { name: "code", label: "کد", required: true, ltr: true }]} />;

export function Roles() {
  const [editing, setEditing] = useState<Schema["Role"] | "new" | null>(null);
  const remove = useAction((id: number) => api(`admin/roles/${id}/`, { method: "DELETE" }), { success: "نقش حذف شد." });
  return (
    <>
      <PageHeader title="نقش‌ها و مجوزها"><Button onClick={() => setEditing("new")}><Plus />نقش جدید</Button></PageHeader>
      <DataTable<Schema["Role"]> endpoint="admin/roles/" exportable={false} search="نام نقش" onRow={setEditing} columns={[{ key: "name", header: "نقش", primary: true, cell: (r) => r.name }, { key: "text", header: "توضیح", cell: (r) => r.description || "-" }, { key: "kind", header: "برای", cell: (r) => (r.kind === "staff" ? "کارمندان" : "مشتریان") }, { key: "codes", header: "مجوز", cell: (r) => toFa(r.permission_codes.length) }, { key: "users", header: "کاربر", cell: (r) => toFa(r.user_count) }]}
        actions={(r) => <><Button variant="ghost" size="iconSm" aria-label={`ویرایش ${r.name}`} onClick={() => setEditing(r)}><Pencil /></Button>{!r.is_system && <ConfirmButton size="sm" variant="ghost" title="حذف نقش" description={`نقش «${r.name}» حذف می‌شود.`} confirmLabel="حذف" danger onConfirm={() => remove.mutateAsync(r.id)}>حذف</ConfirmButton>}</>} />
      {editing && <RoleDialog role={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
function RoleDialog({ role, onClose }: { role: Schema["Role"] | null; onClose: () => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [codes, setCodes] = useState<string[]>(role?.permission_codes ?? []);
  const save = useAction(() => api(role ? `admin/roles/${role.id}/` : "admin/roles/", { method: role ? "PATCH" : "POST", body: { name, description, permissions: codes, ...(role ? {} : { kind: "staff" }) } }), { success: "نقش ذخیره شد.", onDone: onClose });
  return <Dialog open onOpenChange={onClose} size="lg" title={role ? `نقش ${role.name}` : "نقش جدید"}><form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}><div className="mb-5 grid gap-4 sm:grid-cols-2"><Field label="نام نقش" required>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="توضیح">{(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field></div><PermissionPicker value={codes} onChange={setCodes} portal={role?.kind === "customer"} /><div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>انصراف</Button><Button type="submit" disabled={!name.trim()} loading={save.isPending}>ذخیره</Button></div></form></Dialog>;
}

const ACTIONS: Record<string, string> = {"create": "ایجاد", "update": "ویرایش", "delete": "حذف", "auth.login": "ورود", "auth.logout": "خروج", "auth.login_failed": "ورود ناموفق", "bank_transaction.create": "ثبت تراکنش بانکی", "bank_transaction.review": "بررسی تراکنش بانکی", "check.create": "ثبت چک", "check.status": "تغییر وضعیت چک", "credit.limit": "تغییر سقف اعتبار", "credit.request": "درخواست اعتبار", "credit.review": "بررسی اعتبار", "customer.document": "افزودن مدرک مشتری", "customer.type": "تعیین نوع مشتری", "customer.update": "ویرایش مشتری", "employee.create": "ثبت کارمند", "employee.update": "ویرایش کارمند", "integration.backlog": "ارسال سفارش‌های مانده به پارسیان", "integration.config": "تنظیم اتصال پارسیان", "integration.retry": "ارسال دوباره به پارسیان", "inventory.adjust": "اصلاح موجودی", "inventory.issue": "خروج کالا", "inventory.limits": "تغییر حد هشدار موجودی", "inventory.receipt": "ورود کالا", "invoice.proforma": "صدور پیش‌فاکتور", "invoice.sales": "صدور فاکتور فروش", "invoice.receipt": "صدور رسید", "invoice.credit_note": "صدور اعتبارنامه", "invoice.return": "برگشت از فروش", "invoice.share": "ساخت لینک فاکتور", "journal.post": "ثبت سند حسابداری", "order.create": "ثبت سفارش", "order.created": "ثبت سفارش", "order.submitted": "ارسال سفارش برای بررسی", "order.approved": "تأیید سفارش", "order.rejected": "رد سفارش", "order.cancelled": "لغو سفارش", "order.awaiting_payment": "انتظار پرداخت سفارش", "order.preparing": "آماده‌سازی سفارش", "order.ready": "آمادهٔ ارسال", "order.shipped": "ارسال سفارش", "order.delivered": "تحویل سفارش", "order.change_request": "درخواست تغییر سفارش", "order.change_review": "بررسی درخواست تغییر", "order.note": "یادداشت سفارش", "payment.create": "ثبت پرداخت", "payment.approve": "تأیید پرداخت", "payment.reject": "رد پرداخت", "payment.reverse": "برگشت پرداخت", "payment.allocate": "تخصیص پرداخت", "period.close": "بستن یا بازگشایی دوره", "price.update": "تغییر قیمت", "product.create": "ثبت محصول", "product.delete": "حذف محصول", "product.import": "ورود محصول از اکسل", "registration.create": "درخواست ثبت‌نام", "registration.status": "بررسی ثبت‌نام", "role.permissions": "تغییر مجوزهای نقش", "settings.update": "تغییر تنظیمات", "user.access": "تغییر دسترسی کاربر"};
export function Audit() {
  const [detail, setDetail] = useState<Schema["AuditLog"] | null>(null);
  const columns: Column<Schema["AuditLog"]>[] = [{ key: "action", header: "عملیات", primary: true, cell: (a) => ACTIONS[a.action] ?? <Ltr>{a.action}</Ltr> }, { key: "date", header: "زمان", cell: (a) => formatDateTime(a.created_at) }, { key: "user", header: "کاربر", cell: (a) => a.user_name || "سیستم" }, { key: "entity", header: "مورد", cell: (a) => <Ltr>{a.entity} {a.entity_id}</Ltr> }, { key: "summary", header: "شرح", cell: (a) => a.summary || "-" }, { key: "ip", header: "IP", cell: (a) => <Ltr>{a.ip_address || "-"}</Ltr>, hideOnMobile: true }];
  const box = (title: string, v: unknown) => <div className="min-w-0"><h3 className="mb-1 text-sm">{title}</h3><pre dir="ltr" className="max-h-96 overflow-auto rounded-lg bg-page p-3 text-xs">{v ? JSON.stringify(v, null, 2) : "-"}</pre></div>;
  return <><PageHeader title="گزارش فعالیت کاربران" description="این گزارش فقط افزودنی است و قابل ویرایش یا حذف نیست." /><DataTable endpoint="admin/audit-logs/" columns={columns} onRow={setDetail} search="کاربر، عملیات یا شرح" filters={[{ name: "user", label: "کارمند", type: "remote", source: SOURCES.employeeUser }, { name: "created_at__date__gte", label: "از تاریخ", type: "date" }, { name: "created_at__date__lte", label: "تا تاریخ", type: "date" }]} />{detail && <Dialog open onOpenChange={() => setDetail(null)} size="lg" title={ACTIONS[detail.action] ?? detail.action}><Details className="mb-5 lg:grid-cols-4" items={[["کاربر", detail.user_name || "سیستم"], ["زمان", formatDateTime(detail.created_at)], ["مورد", <Ltr key="e">{detail.entity} {detail.entity_id}</Ltr>], ["IP", <Ltr key="i">{detail.ip_address || "-"}</Ltr>]]} /><div className="grid gap-4 sm:grid-cols-2">{box("پیش از تغییر", detail.old_value)}{box("پس از تغییر", detail.new_value)}</div></Dialog>}</>;
}

export function Messages() {
  const [open, setOpen] = useState<Schema["ContactMessage"] | null>(null);
  const mark = useAction(({ id, is_handled }: { id: number; is_handled: boolean }) => api(`admin/contact-messages/${id}/`, { method: "PATCH", body: { is_handled } }), { success: "ثبت شد.", onDone: () => setOpen(null) });
  return <><PageHeader title="پیام‌های تماس" /><DataTable<Schema["ContactMessage"]> endpoint="admin/contact-messages/" onRow={setOpen} search="نام، موبایل یا موضوع" empty="پیامی نرسیده است" filters={[{ name: "is_handled", label: "وضعیت", type: "select", options: [["false", "پیگیری‌نشده"], ["true", "پیگیری‌شده"]] }]} columns={[{ key: "subject", header: "موضوع", primary: true, cell: (m) => m.subject }, { key: "name", header: "نام", cell: (m) => m.name }, { key: "mobile", header: "موبایل", cell: (m) => <Ltr>{m.mobile}</Ltr> }, { key: "date", header: "زمان", cell: (m) => formatDateTime(m.created_at) }, { key: "status", header: "وضعیت", cell: (m) => (m.is_handled ? <Badge tone="ok">پیگیری‌شده</Badge> : <Badge tone="wait">پیگیری‌نشده</Badge>) }]} />{open && <Dialog open onOpenChange={() => setOpen(null)} title={open.subject}><p className="mb-4 text-sm text-muted">{open.name}، <Ltr>{open.mobile}</Ltr></p><p className="leading-8 whitespace-pre-line">{open.message}</p><Button className="mt-6" loading={mark.isPending} onClick={() => mark.mutate({ id: open.id, is_handled: !open.is_handled })}>{open.is_handled ? "بازگرداندن به پیگیری‌نشده" : "پیگیری شد"}</Button></Dialog>}</>;
}

export function Notifications() {
  const [tab, setTab] = useState<"sms" | "templates">("sms");
  const [editing, setEditing] = useState<Schema["Template"] | null>(null);
  const retry = useAction((id: number) => api(`admin/sms/${id}/retry/`, { method: "POST" }), { success: "در صف ارسال دوباره قرار گرفت." });
  return (
    <>
      <PageHeader title="اطلاع‌رسانی و پیامک" description="سرویس پیامک، فرستنده و کلید از تنظیمات تعیین می‌شود." />
      <Tabs value={tab} onChange={setTab} items={[{ value: "sms", label: "پیامک‌ها" }, { value: "templates", label: "قالب پیام‌ها" }]} />
      {tab === "sms" ? <DataTable<Schema["Sms"]> endpoint="admin/sms/" id="s" search="موبایل، نام یا رویداد" empty="پیامکی ثبت نشده است" filters={[{ name: "status", label: "وضعیت", type: "select", options: [["pending", "در صف"], ["sending", "در حال ارسال"], ["sent", "ارسال‌شده"], ["failed", "ناموفق"], ["skipped", "ارسال‌نشده"]] }]} columns={[{ key: "mobile", header: "گیرنده", primary: true, cell: (s) => <><Ltr>{s.mobile}</Ltr>{s.user_name && <span className="block text-xs text-muted">{s.user_name}</span>}</> }, { key: "text", header: "متن", cell: (s) => <span className="block max-w-md text-xs">{s.text}</span> }, { key: "status", header: "وضعیت", cell: (s) => <Status value={s.status} label={s.status_display} /> }, { key: "error", header: "خطا", cell: (s) => <span className="text-xs">{s.error || "-"}</span> }, { key: "date", header: "زمان", sort: "created_at", cell: (s) => formatDateTime(s.sent_at ?? s.created_at) }]} actions={(s) => (s.status === "failed" || s.status === "skipped") && s.text !== "(کد یک‌بارمصرف)" && <Button size="sm" variant="outline" onClick={() => retry.mutate(s.id)}>ارسال دوباره</Button>} />
        : <DataTable<Schema["Template"]> endpoint="admin/notification-templates/" id="t" exportable={false} search="رویداد یا متن" onRow={setEditing} pageSize={50} columns={[{ key: "event", header: "رویداد", primary: true, cell: (t) => t.event_label }, { key: "body", header: "متن", cell: (t) => <span className="block max-w-lg text-xs">{t.body}</span> }, { key: "sms", header: "پیامک", cell: (t) => (t.sms_enabled ? "بله" : "خیر") }, { key: "app", header: "اعلان پنل", cell: (t) => (t.in_app_enabled ? "بله" : "خیر") }]} />}
      {editing && <FormDialog open onClose={() => setEditing(null)} title={editing.event_label} description={`متغیرهای مجاز: ${editing.variables.map((v) => `{${v}}`).join("، ")}`} path={`admin/notification-templates/${editing.id}/`} method="PATCH" columns={1} initial={editing} fields={[{ name: "title", label: "عنوان اعلان", required: true }, { name: "body", label: "متن", type: "textarea", required: true, hint: "رمز، شماره کارت و مانده حساب را در پیامک ننویسید." }, { name: "sms_enabled", label: "پیامک فرستاده شود", type: "checkbox" }, { name: "in_app_enabled", label: "در پنل نمایش داده شود", type: "checkbox" }]} />}
    </>
  );
}

type Setting = { key: string; label: string; type: string; value: unknown };
type Groups = { groups: { key: string; label: string; items: Setting[] }[] };
const HINTS: Record<string, string> = {
  "home.slide_seconds": "بین ۳ تا ۶۰ ثانیه.", "home.notice_seconds": "بین ۱۰ تا ۳۰۰ ثانیه؛ عدد بیشتر یعنی حرکت آرام‌تر.",
  "seo.title_page": "متغیرها: ⁦%title%⁩ نام، ⁦%sep%⁩ جداکننده، ⁦%sitename%⁩ نام سایت.", "seo.title_product": "علاوه بر آن‌ها: ⁦%sku%⁩ کد، ⁦%brand%⁩ برند، ⁦%category%⁩ دسته.", "seo.desc_vehicle": "⁦%maker%⁩ نام خودروساز است.",
  "seo.profiles": "هر نشانی کامل با ⁦https://⁩ در یک خط.", "seo.verify_google": "کد یا کل تگ meta را بچسبانید.", "seo.ga4": "مثل ⁦G-ABC123DEF4⁩. خالی یعنی آمار گوگل خاموش است.", "seo.indexnow_key": "خالی بگذارید تا هنگام اولین ارسال ساخته شود.",
  "seo.robots_extra": "مثل ⁦Disallow: /private⁩. پنل‌ها همیشه بسته‌اند.", "seo.block_all": "فقط تا پیش از راه‌اندازی روشن باشد.", "seo.search_box": "نشانی صفحهٔ جستجو را به موتورهای جستجو می‌گوید.",
};
/** Settings of one area. The endpoint decides which groups the person may see and change. */
export function SettingsForm({ endpoint, first = "", children }: { endpoint: string; first?: string; children?: React.ReactNode }) {
  const client = useQueryClient();
  const [tab, setTab] = useState(first);
  const { data, error, refetch } = useQuery({ queryKey: ["settings", endpoint], queryFn: () => api<Groups>(endpoint) });
  const provinces = useQuery({ queryKey: ["provinces"], queryFn: () => api<Schema["Province"][]>("public/provinces/"), staleTime: Infinity }).data ?? [];
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  const group = data.groups.find((g) => g.key === tab) ?? data.groups[0];
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api(endpoint, { method: "PATCH", body: draft });
      setDraft({});
      toast.success("تنظیمات ذخیره شد.");
      await client.invalidateQueries({ predicate: (q) => q.queryKey !== SESSION_KEY });
    } catch (x) { toast.error((x as Error).message); } finally { setSaving(false); }
  };
  const control = (s: Setting) => {
    const raw = s.key in draft ? draft[s.key] : s.value, set = (v: unknown) => setDraft((d) => ({ ...d, [s.key]: v })), text = raw === null || raw === undefined ? "" : String(raw);
    if (s.type === "boolean") return <Checkbox key={s.key} className="self-end pb-1" label={s.label} checked={Boolean(raw)} onChange={(e) => set(e.target.checked)} />;
    if (s.type === "provinces") { const chosen = (raw as string[]) ?? []; return <fieldset key={s.key} className="sm:col-span-full"><legend className="mb-1.5 text-sm font-medium text-title">{s.label}</legend><div className="grid grid-cols-2 rounded-lg border p-3 sm:grid-cols-4 lg:grid-cols-5">{provinces.map((p) => <Checkbox key={p.code} label={p.name} checked={chosen.includes(p.code)} onChange={(e) => set(e.target.checked ? [...chosen, p.code] : chosen.filter((c) => c !== p.code))} />)}</div></fieldset>; }
    const label = s.key === "sales.default_shipping" ? "هزینهٔ حمل پیش‌فرض" : s.label;
    return <Field key={s.key} label={label} required className={s.type === "textarea" ? "sm:col-span-full" : ""} hint={HINTS[s.key] ?? (s.type === "secret" ? (s.value ? "ثبت شده است؛ برای تغییر، مقدار تازه را بنویسید." : "رمزنگاری‌شده نگهداری می‌شود.") : undefined)}>{(p) => s.type.startsWith("choice:") ? <Select {...p} value={text} onChange={(e) => set(e.target.value)}>{s.type.slice(7).split(",").map((o) => { const [v, l] = o.split("|"); return <option key={v} value={v}>{l}</option>; })}</Select>
      : s.type === "textarea" ? <Textarea {...p} value={text} rows={s.key === "company.about" ? 6 : 3} onChange={(e) => set(e.target.value)} />
      : s.type === "secret" ? <PasswordInput {...p} autoComplete="new-password" value={s.key in draft ? text : ""} onChange={(e) => set(e.target.value)} />
      : s.type === "image" ? <ImageInput {...p} value={text ? `/api/files/${fileId(text)}/` : null} onChange={(url) => set(url ? fileId(url) : null)} />
      : s.key === "sales.default_shipping" ? <MoneyInput {...p} value={text.split(".")[0]} onChange={(v) => set(v || "0")} />
      : s.type === "integer" ? <NumberInput {...p} value={text} onChange={(v) => set(v === "" ? null : Number(v))} />
      : s.type === "decimal" ? <Input {...p} inputMode="decimal" value={toFa(text)} onChange={(e) => set(toEn(e.target.value).replace("٫", ".").replace(/[^\d.]/g, ""))} />
      : <Input {...p} value={text} onChange={(e) => set(e.target.value)} />}</Field>;
  };
  return (
    <>
      {data.groups.length > 1 && <Tabs value={group.key} onChange={setTab} items={data.groups.map((g) => ({ value: g.key, label: g.label }))} />}
      <Card><form onSubmit={save}><div className="grid gap-5 sm:grid-cols-2">{group.items.map(control)}</div><div className="mt-6 flex items-center gap-3"><Button type="submit" loading={saving} disabled={!Object.keys(draft).length}>ذخیرهٔ تنظیمات</Button>{Object.keys(draft).length > 0 && <span className="text-sm text-wait">تغییرها هنوز ذخیره نشده‌اند.</span>}</div></form></Card>
      {children}
    </>
  );
}
export const SettingsPage = () => <><PageHeader title="تنظیمات" /><SettingsForm endpoint="admin/settings/" first="company"><ClearCacheCard /></SettingsForm></>;
