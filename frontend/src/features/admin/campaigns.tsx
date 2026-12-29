"use client";
import { useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm, type FormField, toBody, type Values } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Input, MoneyInput, NumberInput, Select } from "@/components/ui/controls";
import { Badge, PageHeader } from "@/components/ui/display";
import { ConfirmButton, Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDate, formatNumber, toEn, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { ACTIVE, SOURCES, tehranDate, tehranEnd, tehranStart } from "./sources";

type Rule = { kind: "percent" | "amount"; value: string; min_quantity: string };
type Campaign = Omit<Schema["Campaign"], "selected"> & { selected: Record<"products" | "brands" | "categories" | "customers", { id: number; label: string }[]> };
const AUDIENCE = [["all", "همهٔ مشتریان"], ["retailer", "فروشندگان"], ["technician", "تعمیرکاران"], ["customers", "مشتریان انتخابی"]] as const;
const SCOPE = [["all", "همهٔ محصولات"], ["brands", "برندها"], ["categories", "دسته‌ها"], ["products", "محصولات انتخابی"]] as const;

function state(c: Campaign) {
  const now = new Date().toISOString();
  if (!c.is_active) return <Badge>غیرفعال</Badge>;
  if (new Date(c.starts_at).toISOString() > now) return <Badge tone="info">هنوز شروع نشده</Badge>;
  if (c.ends_at && new Date(c.ends_at).toISOString() < now) return <Badge>پایان‌یافته</Badge>;
  return <Badge tone="ok">در حال اجرا</Badge>;
}
export function Campaigns() {
  const { can } = useSession();
  const { money } = useMoney();
  const [editing, setEditing] = useState<Campaign | "new" | null>(null);
  const remove = useAction((id: number) => api(`admin/campaigns/${id}/`, { method: "DELETE" }), { success: "جشنواره حذف شد." });
  const columns: Column<Campaign>[] = [{ key: "title", header: "جشنواره", primary: true, cell: (c) => c.title }, { key: "who", header: "مخاطب", cell: (c) => c.audience_display }, { key: "scope", header: "شامل", cell: (c) => c.scope_display }, { key: "rules", header: "تخفیف", cell: (c) => c.rules.map((r) => `${r.kind === "percent" ? `${formatNumber(r.value)}٪` : money(r.value)}${(r.min_quantity ?? 1) > 1 ? ` از ${toFa(r.min_quantity!)}` : ""}`).join("، ") }, { key: "start", header: "آغاز", cell: (c) => formatDate(c.starts_at) }, { key: "end", header: "پایان", cell: (c) => (c.ends_at ? formatDate(c.ends_at) : "بدون پایان") }, { key: "state", header: "وضعیت", cell: state }];
  return (
    <>
      <PageHeader title="جشنواره‌ها" description="بیشترین تخفیف واجد شرایط اعمال می‌شود و تخفیف‌ها با هم جمع نمی‌شوند.">{can("campaigns.manage") && <Button onClick={() => setEditing("new")}><Plus />جشنوارهٔ جدید</Button>}</PageHeader>
      <DataTable endpoint="admin/campaigns/" columns={columns} onRow={can("campaigns.manage") ? setEditing : undefined} search="عنوان جشنواره" empty="جشنواره‌ای تعریف نشده است" filters={[{ name: "audience", label: "مخاطب", type: "select", options: AUDIENCE }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]}
        actions={can("campaigns.manage") ? (c) => <><Button variant="ghost" size="iconSm" aria-label={`ویرایش ${c.title}`} onClick={() => setEditing(c)}><Pencil /></Button><ConfirmButton variant="ghost" size="iconSm" className="text-muted hover:text-bad" title="حذف جشنواره" description="سفارش‌های ثبت‌شده تغییر نمی‌کنند." confirmLabel="حذف" danger onConfirm={() => remove.mutateAsync(c.id)}><Trash2 aria-label={`حذف ${c.title}`} /></ConfirmButton></> : undefined} />
      {editing && <CampaignDialog campaign={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
function CampaignDialog({ campaign: c, onClose }: { campaign: Campaign | null; onClose: () => void }) {
  const client = useQueryClient();
  const [rules, setRules] = useState<Rule[]>(c ? c.rules.map((r) => ({ kind: r.kind, value: r.kind === "percent" ? String(Number(r.value)) : r.value.split(".")[0], min_quantity: String(r.min_quantity ?? 1) })) : [{ kind: "percent", value: "", min_quantity: "1" }]);
  const labels = (k: keyof Campaign["selected"]) => Object.fromEntries((c?.selected[k] ?? []).map((x) => [String(x.id), x.label]));
  const set = (i: number, change: Partial<Rule>) => setRules(rules.map((r, n) => (n === i ? { ...r, ...change } : r)));
  const fields: FormField[] = [
    { name: "title", label: "عنوان", required: true }, { name: "is_active", label: "فعال", type: "checkbox" }, { name: "starts_at", label: "تاریخ آغاز", type: "date", required: true }, { name: "ends_at", label: "تاریخ پایان", type: "date", hint: "خالی یعنی بدون پایان." },
    { name: "audience", label: "مخاطب", type: "select", required: true, options: AUDIENCE }, { name: "scope", label: "شامل", type: "select", required: true, options: SCOPE }, { name: "customers", label: "مشتریان", type: "remotes", required: true, source: SOURCES.activeCustomer, labels: labels("customers"), showIf: (v) => v.audience === "customers" },
    { name: "brands", label: "برندها", type: "remotes", required: true, source: SOURCES.brand, labels: labels("brands"), showIf: (v) => v.scope === "brands" }, { name: "categories", label: "دسته‌ها", type: "remotes", required: true, source: SOURCES.category, labels: labels("categories"), showIf: (v) => v.scope === "categories" }, { name: "products", label: "محصولات", type: "remotes", required: true, source: SOURCES.product, labels: labels("products"), showIf: (v) => v.scope === "products" },
    { name: "min_order_amount", label: "حداقل مبلغ سفارش", type: "money" }, { name: "image", label: "تصویر", type: "image" }, { name: "description", label: "توضیح برای مشتری", type: "textarea" },
  ];
  return (
    <Dialog open onOpenChange={onClose} size="lg" title={c ? `ویرایش ${c.title}` : "جشنوارهٔ جدید"}>
      <AutoForm fields={fields} submitLabel="ذخیره" onCancel={onClose} initial={c ? { ...c, starts_at: tehranDate(c.starts_at), ends_at: tehranDate(c.ends_at) } : { is_active: true, audience: "all", scope: "all", starts_at: tehranDate(new Date().toISOString()), min_order_amount: "0" }}
        onSubmit={async (values) => {
          const body = toBody(fields, values) as Values;
          if (rules.some((r) => !Number(r.value))) throw new Error("مقدار تخفیف را وارد کنید.");
          await api(c ? `admin/campaigns/${c.id}/` : "admin/campaigns/", { method: c ? "PATCH" : "POST", body: { ...body, min_order_amount: body.min_order_amount ?? "0", starts_at: tehranStart(body.starts_at), ends_at: tehranEnd(body.ends_at), rules: rules.map((r) => ({ ...r, min_quantity: Number(r.min_quantity) || 1 })) } });
          toast.success("جشنواره ذخیره شد.");
          await client.invalidateQueries();
          onClose();
        }}>
        <fieldset className="mt-6 border-t pt-4"><legend className="sr-only">پله‌های تخفیف</legend><h3 className="mb-3 text-sm">پله‌های تخفیف</h3>
          <ul className="grid gap-2">{rules.map((r, i) => <li key={i} className="grid grid-cols-[1fr_1fr] items-center gap-2 sm:grid-cols-[9rem_1fr_1fr_auto]"><Select aria-label="نوع تخفیف" value={r.kind} onChange={(e) => set(i, { kind: e.target.value as Rule["kind"], value: "" })}><option value="percent">درصدی</option><option value="amount">مبلغی</option></Select>{r.kind === "percent" ? <Input aria-label="درصد تخفیف" placeholder="درصد" inputMode="decimal" value={toFa(r.value)} onChange={(e) => set(i, { value: toEn(e.target.value).replace("٫", ".").replace(/[^\d.]/g, "") })} /> : <MoneyInput aria-label="مبلغ تخفیف هر واحد" placeholder="هر واحد" value={r.value} onChange={(value) => set(i, { value })} />}<label className="flex items-center gap-2 text-sm whitespace-nowrap">از تعداد<NumberInput value={r.min_quantity} onChange={(min_quantity) => set(i, { min_quantity })} /></label><Button variant="ghost" size="icon" aria-label="حذف پله" disabled={rules.length < 2} onClick={() => setRules(rules.filter((_, n) => n !== i))}><Trash2 /></Button></li>)}</ul>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setRules([...rules, { kind: "percent", value: "", min_quantity: "" }])}><Plus />پلهٔ تازه</Button></fieldset>
      </AutoForm>
    </Dialog>
  );
}
