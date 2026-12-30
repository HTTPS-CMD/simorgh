"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Download, FileUp, ImagePlus, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm, FormDialog, type FormField, toBody, uploadImage, type Values } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FileInput, RemoteSelect, Select } from "@/components/ui/controls";
import { Card, Details, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Stat, StatGrid, Status, Tabs } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { ProductImage } from "@/features/catalog/media";
import { api, download } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime, formatNumber, toEn, toFa, yearRange } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { Crud } from "./crud";
import { Supply } from "./price-lists";
import { ACTIVE, SOURCES, SUPPLY } from "./sources";

type Prices = { base: string | null; credit: string | null; cash: string | null };
type Product = Omit<Schema["Product"], "prices"> & { prices: Prices | null };
const PRODUCT_STATUS = [["active", "فعال"], ["inactive", "غیرفعال"], ["discontinued", "توقف عرضه"]] as const;
const active = <T extends { is_active?: boolean }>(): Column<T> => ({ key: "active", header: "وضعیت", cell: (r) => <Status value={r.is_active ? "active" : "off"} label={r.is_active ? "فعال" : "غیرفعال"} /> });
const thumb = (src?: string | null) => (src ? <img src={src} alt="" className="size-9 rounded-lg border bg-card object-contain" /> : null);
const withImage = (src: string | null | undefined, name: string) => <span className="inline-flex items-center gap-3">{thumb(src)}{name}</span>;

export function Brands() {
  return <Crud<Schema["Brand"]> title="برندها" noun="برند" endpoint="admin/brands/" need="catalog.manage" name={(b) => b.name} search="نام برند" filters={[{ name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]} initial={{ is_active: true, sort_order: 0 }}
    columns={[{ key: "name", header: "برند", primary: true, cell: (b) => withImage(b.logo, b.name) }, { key: "country", header: "کشور", cell: (b) => b.country || "-" }, { key: "count", header: "محصول", cell: (b) => <Link href={`/admin/products?brand=${b.id}`} className="hover:underline">{toFa(b.product_count)}</Link> }, active()]}
    fields={[{ name: "name", label: "نام برند", required: true }, { name: "country", label: "کشور" }, { name: "description", label: "معرفی", type: "textarea" }, { name: "logo", label: "لوگو", type: "image", hint: "فقط لوگویی که اجازهٔ استفاده از آن را دارید.", wide: true }, { name: "sort_order", label: "ترتیب نمایش", type: "number" }, { name: "import_label", label: "نام در فایل اکسل", hint: "اگر تأمین‌کننده این برند را با نام دیگری می‌نویسد، همان را اینجا بگذارید." }, { name: "in_price_menu", label: "لیست قیمت جدا در منو", type: "checkbox" }, { name: "is_active", label: "فعال", type: "checkbox" }]} />;
}
export function Categories() {
  return <Crud<Schema["Category"]> title="دسته‌بندی‌ها" noun="دسته" endpoint="admin/categories/" need="catalog.manage" name={(c) => c.name} search="نام دسته" initial={{ is_active: true, sort_order: 0 }} filters={[{ name: "parent", label: "دستهٔ اصلی", type: "remote", source: SOURCES.parentCategory }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]}
    columns={[{ key: "name", header: "دسته", primary: true, cell: (c) => withImage(c.image, c.name) }, { key: "parent", header: "زیرمجموعهٔ", cell: (c) => c.parent_name || "دستهٔ اصلی" }, { key: "count", header: "محصول", cell: (c) => toFa(c.product_count) }, active()]}
    fields={(row) => [{ name: "name", label: "نام دسته", required: true }, { name: "parent", label: "زیرمجموعهٔ", type: "remote", source: SOURCES.parentCategory, initialLabel: row?.parent_name ?? undefined, hint: "خالی بماند، دستهٔ اصلی است." }, { name: "description", label: "توضیح", type: "textarea" }, { name: "image", label: "تصویر", type: "image", wide: true }, { name: "sort_order", label: "ترتیب نمایش", type: "number" }, { name: "is_active", label: "فعال", type: "checkbox" }]} />;
}
export function Vehicles() {
  const [tab, setTab] = useState<"models" | "makers">("models");
  return (
    <>
      <PageHeader title="خودروها" description="خودروسازها و مدل‌هایی که در کاتالوگ و سازگاری قطعه‌ها استفاده می‌شوند." />
      <Tabs value={tab} onChange={setTab} items={[{ value: "models", label: "مدل‌ها" }, { value: "makers", label: "خودروسازها" }]} />
      {tab === "models" ? (
        <Crud<Schema["VehicleModel"]> embedded id="m" title="مدل‌ها" noun="مدل" endpoint="admin/vehicles/" need="catalog.manage" name={(v) => v.name} search="نام مدل" initial={{ is_active: true, sort_order: 0 }} filters={[{ name: "manufacturer", label: "خودروساز", type: "remote", source: SOURCES.manufacturer }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]}
          columns={[{ key: "name", header: "مدل", primary: true, cell: (v) => withImage(v.image, v.name) }, { key: "maker", header: "خودروساز", cell: (v) => v.manufacturer_name }, { key: "brand", header: "برند خودرو", cell: (v) => v.brand || "-" }, { key: "years", header: "سال ساخت", cell: (v) => yearRange(v.year_from, v.year_to) || "-" }, { key: "count", header: "قطعه", cell: (v) => toFa(v.product_count) }, active()]}
          fields={(row) => [{ name: "manufacturer", label: "خودروساز", type: "remote", required: true, source: SOURCES.manufacturer, initialLabel: row?.manufacturer_name }, { name: "name", label: "نام مدل", required: true }, { name: "brand", label: "برند خودرو", hint: "برای نمونه پژو یا چری." }, { name: "keywords", label: "کلمه‌های تشخیص در نام کالا", hint: "با ویرگول جدا کنید. هنگام ورود لیست قیمت، کالایی که این کلمه در نامش باشد به این خودرو وصل می‌شود." }, { name: "year_from", label: "از سال", type: "number" }, { name: "year_to", label: "تا سال", type: "number", hint: "خالی یعنی هنوز تولید می‌شود." }, { name: "sort_order", label: "ترتیب نمایش", type: "number" }, { name: "description", label: "توضیح", type: "textarea" }, { name: "image", label: "تصویر", type: "image", wide: true }, { name: "is_active", label: "فعال", type: "checkbox" }]} />
      ) : (
        <Crud<Schema["Manufacturer"]> embedded id="k" title="خودروسازها" noun="خودروساز" endpoint="admin/manufacturers/" need="catalog.manage" name={(m) => m.name} search="نام خودروساز" initial={{ is_active: true, sort_order: 0 }}
          columns={[{ key: "name", header: "خودروساز", primary: true, cell: (m) => withImage(m.logo, m.name) }, { key: "count", header: "مدل", cell: (m) => toFa(m.model_count) }, active()]}
          fields={[{ name: "name", label: "نام خودروساز", required: true }, { name: "sort_order", label: "ترتیب نمایش", type: "number" }, { name: "logo", label: "لوگو", type: "image", hint: "فقط لوگوی مجاز شرکت.", wide: true }, { name: "is_active", label: "فعال", type: "checkbox" }]} />
      )}
    </>
  );
}

export function Products() {
  const { can } = useSession();
  const { money } = useMoney();
  const bulk = useAction(async ({ rows, status }: { rows: Product[]; status: string }) => { for (const r of rows) await api(`admin/products/${r.id}/`, { method: "PATCH", body: { status } }); }, { success: "وضعیت محصول‌ها عوض شد." });
  const columns: Column<Product>[] = [
    { key: "name", header: "محصول", primary: true, sort: "name", cell: (p) => withImage(p.images[0], p.name) }, { key: "sku", header: "کد", sort: "sku", cell: (p) => <Ltr>{p.sku}</Ltr> }, { key: "brand", header: "برند", cell: (p) => p.brand_name }, { key: "category", header: "دسته", cell: (p) => p.category_name, hideOnMobile: true },
    { key: "stock", header: "قابل فروش", cell: (p) => <Supply product={p} /> },
    ...(can("prices.view") ? [{ key: "credit", header: "قیمت اعتباری", end: true, cell: (p: Product) => money(p.prices?.credit) }, { key: "cash", header: "قیمت نقدی", end: true, cell: (p: Product) => money(p.prices?.cash) }] : []), { key: "status", header: "وضعیت", cell: (p) => <Status value={p.status === "inactive" ? "off" : p.status} label={p.status_display} /> },
  ];
  return (
    <>
      <PageHeader title="محصولات">{can("products.import") && <Button asChild variant="outline"><Link href="/admin/products/import"><FileUp />ورود از اکسل</Link></Button>}{can("products.create") && <Button asChild><Link href="/admin/products/new"><Plus />محصول جدید</Link></Button>}</PageHeader>
      <DataTable endpoint="admin/products/" columns={columns} href={(p) => `/admin/products/${p.id}`} search="نام، کد، بارکد یا کد پارسیان" filters={[{ name: "brand", label: "برند", type: "remote", source: SOURCES.brand }, { name: "category", label: "دسته", type: "remote", source: SOURCES.category }, { name: "vehicle", label: "خودرو", type: "remote", source: SOURCES.vehicle }, { name: "status", label: "وضعیت", type: "select", options: PRODUCT_STATUS }]}
        bulk={can("products.update") ? (rows, clear) => <>{PRODUCT_STATUS.slice(0, 2).map(([s, label]) => <Button key={s} size="sm" variant="outline" loading={bulk.isPending} onClick={() => bulk.mutate({ rows, status: s }, { onSuccess: clear })}>{s === "active" ? "فعال کردن" : "غیرفعال کردن"}<span className="sr-only">{label}</span></Button>)}</> : undefined} />
    </>
  );
}

function ImagesEditor({ value, onChange }: { value: { id: string; url: string }[]; onChange: (v: { id: string; url: string }[]) => void }) {
  const [busy, setBusy] = useState(false);
  const add = async (file: File | null) => { if (!file) return; setBusy(true); try { onChange([...value, await uploadImage(file)]); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <Card title="تصویرها" className="mt-6" action={busy && <span role="status" className="text-xs text-muted">در حال بارگذاری…</span>}>
      {value.length > 0 && <ul className="mb-4 flex flex-wrap gap-3">{value.map((x, i) => <li key={x.id} className="relative w-28 rounded-lg border p-1.5"><img src={x.url} alt={`تصویر ${toFa(i + 1)}`} className="aspect-square w-full object-contain" /><div className="mt-1 flex justify-between"><Button variant="ghost" size="iconSm" disabled={i === 0} aria-label="جلوتر" onClick={() => onChange(value.map((y, n) => (n === i - 1 ? x : n === i ? value[i - 1] : y)))}><ArrowUp className="rotate-90" /></Button><Button variant="ghost" size="iconSm" aria-label="حذف تصویر" onClick={() => onChange(value.filter((y) => y !== x))}><X /></Button></div>{i === 0 && <span className="absolute start-1.5 top-1.5 rounded bg-navy px-1.5 text-xs text-white">اصلی</span>}</li>)}</ul>}
      <div className="flex max-w-md items-center gap-3"><ImagePlus className="size-5 text-muted" aria-hidden /><FileInput id="product-image" value={null} onChange={add} accept="image/jpeg,image/png,image/webp" disabled={busy} /></div>
    </Card>
  );
}

function ProductForm({ product, onDone }: { product?: Product; onDone?: () => void }) {
  const client = useQueryClient();
  const router = useRouter();
  const { can } = useSession();
  const [images, setImages] = useState((product?.images ?? []).map((url, i) => ({ url, id: product!.image_ids[i] })));
  const labels = Object.fromEntries((product?.vehicles ?? []).map((v) => [String(v.id), v.name]));
  const pricing = !product && can("prices.update");
  const fields: FormField[] = [
    { name: "name", label: "نام محصول", required: true }, { name: "sku", label: "کد محصول (SKU)", required: true, ltr: true }, { name: "brand", label: "برند", type: "remote", required: true, source: SOURCES.brand, initialLabel: product?.brand_name }, { name: "category", label: "دسته", type: "remote", required: true, source: SOURCES.category, initialLabel: product?.category_name },
    { name: "part_type", label: "نوع قطعه", hint: "برای نمونه جلو، عقب، چپ یا راست." }, { name: "technical_code", label: "مشخصهٔ فنی", ltr: true }, { name: "pack_info", label: "تعداد در بسته" }, { name: "supply", label: "موجودی", type: "select", required: true, options: SUPPLY, hint: "کالای «بدون شمارش» بدون ثبت در انبار فروخته می‌شود. اگر موجودی را در انبار ثبت می‌کنید، «بر اساس موجودی انبار» را انتخاب کنید." }, { name: "unit", label: "واحد", required: true }, { name: "min_order_quantity", label: "حداقل سفارش", type: "number", required: true, min: 1 }, { name: "status", label: "وضعیت", type: "select", required: true, options: PRODUCT_STATUS },
    { name: "barcodes", label: "بارکدها", ltr: true, hint: "چند بارکد را با ویرگول جدا کنید." }, { name: "parsian_code", label: "کد کالا در پارسیان", ltr: true }, { name: "vehicles", label: "خودروهای سازگار", type: "remotes", source: SOURCES.vehicle, labels }, { name: "description", label: "توضیحات", type: "textarea" },
    ...(pricing ? ([{ name: "base", label: "قیمت پایه", type: "money" }, { name: "credit", label: "قیمت اعتباری", type: "money" }, { name: "cash", label: "قیمت نقدی", type: "money" }] as FormField[]) : []), { name: "is_featured", label: "نمایش در صفحهٔ اصلی سایت", type: "checkbox" },
  ];
  return (
    <AutoForm fields={fields} submitLabel={product ? "ذخیرهٔ تغییرات" : "ثبت محصول"} onCancel={onDone ?? (() => router.push("/admin/products"))}
      initial={product ? { ...product, barcodes: product.barcodes.join("، "), vehicles: product.vehicles.map((v) => v.id) } : { unit: "عدد", min_order_quantity: 1, status: "active", supply: "stock" }}
      onSubmit={async (values) => {
        const { base, credit, cash, ...body } = toBody(fields, values) as Values;
        const result = await api<{ id: number }>(product ? `admin/products/${product.id}/` : "admin/products/", { method: product ? "PATCH" : "POST", body: { ...body, parsian_code: body.parsian_code || null, barcodes: toEn(String(values.barcodes)).split(/[،,\s]+/).filter(Boolean), images: images.map((x) => x.id), ...(pricing ? { prices: { base, credit, cash } } : {}) } });
        toast.success("محصول ذخیره شد.");
        await client.invalidateQueries();
        if (onDone) onDone();
        else router.push(`/admin/products/${result.id}`);
      }}>
      <ImagesEditor value={images} onChange={setImages} />
    </AutoForm>
  );
}
export const NewProduct = () => <><PageHeader title="محصول جدید" crumbs={[{ label: "محصولات", href: "/admin/products" }, { label: "جدید" }]} /><Card><ProductForm /></Card></>;

type PriceInfo = { prices: Prices; history: { id: number; tier_display: string; old_amount: string | null; new_amount: string | null; reason: string; user_name: string; created_at: string }[] };
export function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const { money } = useMoney();
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "price">("view");
  const { data: p, error, refetch } = useQuery({ queryKey: ["product", id], queryFn: () => api<Product>(`admin/products/${id}/`) });
  const prices = useQuery({ queryKey: ["product-prices", id], queryFn: () => api<PriceInfo>(`admin/products/${id}/prices/`), enabled: can("prices.view") });
  const remove = useAction(() => api(`admin/products/${id}/`, { method: "DELETE" }), { success: "محصول حذف شد.", onDone: () => router.push("/admin/products") });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!p) return <PageSkeleton />;
  const crumbs = [{ label: "محصولات", href: "/admin/products" }, { label: p.sku }];
  if (mode === "edit") return <><PageHeader title={`ویرایش ${p.name}`} crumbs={crumbs} /><Card><ProductForm product={p} onDone={() => setMode("view")} /></Card></>;
  return (
    <>
      <PageHeader title={<>{p.name}<Status value={p.status === "inactive" ? "off" : p.status} label={p.status_display} />{p.is_featured && <Star className="size-5 fill-orange text-orange" aria-label="در صفحهٔ اصلی" />}</>} crumbs={crumbs}>
        {can("prices.update") && <Button onClick={() => setMode("price")}>تغییر قیمت</Button>}{can("products.update") && <Button variant="outline" onClick={() => setMode("edit")}><Pencil />ویرایش</Button>}
        {can("products.delete") && <ConfirmButton variant="dangerOutline" title="حذف محصول" description="محصولی که سابقهٔ سفارش یا گردش انبار دارد حذف نمی‌شود؛ آن را غیرفعال کنید." confirmLabel="حذف" danger onConfirm={() => remove.mutateAsync()}><Trash2 />حذف</ConfirmButton>}
      </PageHeader>
      <div className="grid gap-4">
        <StatGrid><Stat label="موجودی فیزیکی" value={formatNumber(p.physical_quantity)} href={can("inventory.view") ? `/admin/inventory?product=${p.id}` : undefined} /><Stat label="رزروشده" value={formatNumber(p.reserved_quantity)} /><Stat label="قابل فروش" value={<Supply product={p} />} /><Stat label="آخرین همگام‌سازی پارسیان" value={<span className="text-sm">{p.last_inventory_sync ? formatDateTime(p.last_inventory_sync) : "انجام نشده"}</span>} /></StatGrid>
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
          <div className="grid gap-4"><Card title="مشخصات"><Details items={[["برند", p.brand_name], ["دسته", [p.parent_category_name, p.category_name].filter(Boolean).join("، ")], ["مشخصهٔ فنی", p.technical_code && <Ltr>{p.technical_code}</Ltr>], ["نوع قطعه", p.part_type], ["واحد", p.unit], ["تعداد در بسته", p.pack_info && toFa(p.pack_info)], ["حداقل سفارش", toFa(p.min_order_quantity ?? 1)], ["بارکد", <Ltr key="b">{p.barcodes.join("، ") || "-"}</Ltr>], ["کد پارسیان", p.parsian_code && <Ltr>{p.parsian_code}</Ltr>], ["خودروها", p.vehicles.map((v) => v.name).join("، ")]]} />{p.description && <p className="mt-5 border-t pt-4 text-sm leading-7 whitespace-pre-line">{p.description}</p>}</Card>
            {prices.data && <Card title="تاریخچهٔ قیمت" flush>{prices.data.history.length ? <ul className="divide-y">{prices.data.history.map((h) => <li key={h.id} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm"><span>{h.tier_display}<span className="block text-xs text-muted">{formatDateTime(h.created_at)}، {h.user_name}{h.reason && `، ${h.reason}`}</span></span><span className="nums">{h.old_amount && <s className="me-3 text-muted">{money(h.old_amount, false)}</s>}{h.new_amount ? money(h.new_amount) : "حذف شد"}</span></li>)}</ul> : <Empty title="تغییری ثبت نشده است" />}</Card>}</div>
          <div className="grid gap-4"><Card flush><ProductImage src={p.images[0]} name={p.name} />{p.images.length > 1 && <div className="flex flex-wrap gap-2 p-3">{p.images.slice(1).map((x) => <img key={x} src={x} alt="" className="size-14 rounded border object-contain" />)}</div>}</Card>
            {p.prices && <Card title="قیمت"><Details className="sm:grid-cols-1" items={[["پایه", money(p.prices.base)], ["اعتباری", money(p.prices.credit)], ["نقدی", money(p.prices.cash)]]} /></Card>}</div>
        </div>
      </div>
      {mode === "price" && prices.data && <FormDialog open onClose={() => setMode("view")} title="تغییر قیمت" path={`admin/products/${id}/prices/`} method="PUT" success="قیمت‌ها ذخیره شد." columns={1} size="sm" initial={prices.data.prices} fields={[{ name: "base", label: "قیمت پایه", type: "money" }, { name: "credit", label: "قیمت اعتباری", type: "money" }, { name: "cash", label: "قیمت نقدی", type: "money" }, { name: "reason", label: "دلیل تغییر" }]} />}
    </>
  );
}

type ImportRow = { row: number; action: "create" | "update" | "error"; errors: string[]; data: Record<string, string | number | null> };
type Batch = { id: number; filename: string; status: string; summary: { total: number; create: number; update: number; error: number; new_brands?: string[]; new_categories?: string[] }; rows: ImportRow[] };
export function ProductImport() {
  const { can } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [brand, setBrand] = useState(useSearchParams().get("brand") ?? ""), [create, setCreate] = useState(true), [unit, setUnit] = useState("toman");
  const { money } = useMoney();
  const named = useQuery({ queryKey: ["brand", brand], queryFn: () => api<Schema["Brand"]>(`admin/brands/${brand}/`), enabled: Boolean(brand) });
  const [batch, setBatch] = useState<Batch | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const preview = useAction(() => { const form = new FormData(); form.append("file", file!); form.append("unit", unit); if (brand) form.append("brand", brand); if (create && can("catalog.manage")) form.append("create_missing", "true"); return api<Batch>("admin/products/import/preview/", { method: "POST", body: form }); }, { onDone: setBatch });
  const commit = useAction(() => api<Batch>(`admin/products/import/${batch!.id}/commit/`, { method: "POST" }), { success: "محصول‌ها ثبت شدند.", onDone: setBatch });
  const get = (path: string) => download(path).catch((e: Error) => toast.error(e.message));
  const rows = batch?.rows?.filter((r) => !onlyErrors || r.action === "error") ?? [];
  return (
    <>
      <PageHeader title="ورود و خروجی اکسل" crumbs={[{ label: "محصولات", href: "/admin/products" }, { label: "اکسل" }]}>{can("products.view") && <Button variant="outline" onClick={() => get("admin/products/export/")}><Download />خروجی همهٔ محصولات</Button>}</PageHeader>
      <Card title="انتخاب فایل" action={<Button variant="ghost" size="sm" onClick={() => get("admin/products/import/template/")}><Download />فایل نمونه</Button>}>
        <p className="mb-4 max-w-2xl text-sm">ردیف‌ها با «کد محصول» شناخته می‌شوند: کد تازه، محصول جدید می‌سازد و کد موجود، همان محصول را به‌روز می‌کند. فایل لیست قیمت تأمین‌کننده با ستون‌های «کد کالا، نام کالا، قیمت فروش و موجودی» هم همین‌طور خوانده می‌شود. پیش از تأیید شما چیزی ذخیره نمی‌شود.</p>
        <form className="grid max-w-xl gap-4" onSubmit={(e) => { e.preventDefault(); if (file) preview.mutate(); }}>
          <FileInput id="import-file" value={file} onChange={(f) => { setFile(f); setBatch(null); }} accept=".xlsx" />
          <Field label="برند لیست قیمت" hint="فقط برای فایلی که ستون برند ندارد، مثل لیست قیمت ایساکو.">{(x) => <RemoteSelect {...x} source={SOURCES.brand} value={brand} initialLabel={named.data?.name} onChange={(v) => { setBrand(v); setBatch(null); }} clearable placeholder="از ستون برند خوانده شود" />}</Field>
          <Field label="واحد قیمت لیست" hint="فقط برای لیست تأمین‌کننده. فایل خروجی همین سامانه همیشه به ریال خوانده می‌شود.">{(x) => <Select {...x} value={unit} onChange={(e) => { setUnit(e.target.value); setBatch(null); }}><option value="toman">تومان</option><option value="rial">ریال</option></Select>}</Field>
          {can("catalog.manage") && <Checkbox label="برند و دستهٔ تازه خودکار ساخته شود" checked={create} onChange={(e) => { setCreate(e.target.checked); setBatch(null); }} />}
          <Button type="submit" className="justify-self-start" disabled={!file} loading={preview.isPending}>بررسی فایل</Button>
        </form>
      </Card>
      {batch && (
        <div className="mt-4 grid gap-4">
          <StatGrid><Stat label="ردیف" value={toFa(batch.summary.total)} /><Stat label="محصول تازه" value={toFa(batch.summary.create)} /><Stat label="به‌روزرسانی" value={toFa(batch.summary.update)} /><Stat label="خطادار" value={toFa(batch.summary.error)} tone={batch.summary.error ? "bad" : undefined} /></StatGrid>
          {batch.status !== "committed" && (batch.summary.new_brands?.length ?? 0) > 0 && <Card title={`${toFa(batch.summary.new_brands!.length)} برند تازه ساخته می‌شود`}><p className="max-h-40 overflow-y-auto text-sm leading-7">{batch.summary.new_brands!.join("، ")}</p></Card>}
          <Card title={batch.status === "committed" ? "ثبت‌شده" : "پیش‌نمایش"} flush action={<span className="flex items-center gap-2">{batch.summary.error > 0 && <Button size="sm" variant="ghost" onClick={() => setOnlyErrors(!onlyErrors)}>{onlyErrors ? "همهٔ ردیف‌ها" : "فقط خطادارها"}</Button>}{batch.status !== "committed" && <ConfirmButton size="sm" disabled={!(batch.summary.create + batch.summary.update)} title="ثبت محصول‌ها" description={`${toFa(batch.summary.create)} محصول ساخته و ${toFa(batch.summary.update)} محصول به‌روز می‌شود.${batch.summary.error ? ` ${toFa(batch.summary.error)} ردیف خطادار کنار گذاشته می‌شود.` : ""}`} confirmLabel="ثبت" onConfirm={() => commit.mutateAsync()}>ثبت در سامانه</ConfirmButton>}</span>}>
            <div className="max-h-[32rem] overflow-auto"><table className="w-full min-w-[42rem] text-sm"><thead className="sticky top-0 bg-page text-xs text-muted"><tr>{["ردیف", "کد", "نام", "برند", "دسته", "قیمت", "نتیجه"].map((h) => <th key={h} className="px-4 py-2 text-start font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{rows.slice(0, 300).map((r) => <tr key={r.row}><td className="px-4 py-2">{toFa(r.row)}</td><td className="px-4"><Ltr>{r.data.sku}</Ltr></td><td className="px-4">{r.data.name}</td><td className="px-4">{r.data.brand}</td><td className="px-4">{r.data.category}</td><td className="nums px-4 whitespace-nowrap">{Number(r.data.base) > 0 ? money(r.data.base) : "-"}</td><td className="px-4 py-2"><Status value={r.action} label={{ create: "محصول تازه", update: "به‌روزرسانی", error: "خطا" }[r.action]} />{r.errors?.length > 0 && <span className="mt-1 block text-xs text-bad">{toFa(r.errors.join("، "))}</span>}</td></tr>)}</tbody></table></div>
            {rows.length > 300 && <p className="border-t px-5 py-3 text-xs text-muted">۳۰۰ ردیف نخست نشان داده شده است؛ همهٔ ردیف‌ها بررسی و ثبت می‌شوند.</p>}
          </Card>
        </div>
      )}
    </>
  );
}
