"use client";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type { FormField, Values } from "@/components/auto-form";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader, Tabs } from "@/components/ui/display";
import type { Schema } from "@/lib/api/types";
import { formatDate, toFa } from "@/lib/format";
import { Crud } from "./crud";
import { ACTIVE, tehranDate, tehranEnd, tehranStart } from "./sources";
import { SettingsForm } from "./system";

const POSITION = [["hero", "اسلایدر بالای صفحه"], ["promo", "کارت‌های تبلیغاتی"]] as const;
const THEME = [["blue", "آبی"], ["orange", "نارنجی"], ["light", "روشن"]] as const;
const ART = [["none", "بدون طرح"], ["disc", "دیسک و کالیپر ترمز"], ["shock", "کمک‌فنر"], ["plug", "شمع"], ["gears", "چرخ‌دنده"]] as const;
const LINK_HINT = "مثل ⁦/catalog⁩ یا یک نشانی کامل با ⁦https://⁩";

type Timed = { is_active?: boolean; starts_at?: string | null; ends_at?: string | null };
function state(r: Timed) {
  const now = Date.now();
  if (!r.is_active) return <Badge>خاموش</Badge>;
  if (r.starts_at && new Date(r.starts_at).getTime() > now) return <Badge tone="info">از {formatDate(r.starts_at)}</Badge>;
  if (r.ends_at && new Date(r.ends_at).getTime() <= now) return <Badge>پایان‌یافته</Badge>;
  return <Badge tone="ok">روی سایت</Badge>;
}
const WHEN: FormField[] = [
  { name: "starts_at", label: "نمایش از", type: "date", hint: "خالی یعنی از همین حالا." }, { name: "ends_at", label: "نمایش تا", type: "date", hint: "خالی یعنی بدون پایان." },
  { name: "sort_order", label: "ترتیب نمایش", type: "number", hint: "عدد کمتر جلوتر است." }, { name: "is_active", label: "روشن باشد", type: "checkbox" },
];
const toValues = (r: object) => { const t = r as Timed; return { ...r, starts_at: tehranDate(t.starts_at ?? null), ends_at: tehranDate(t.ends_at ?? null) } as Values; };
const transform = (b: Values) => ({ ...b, sort_order: b.sort_order ?? 0, starts_at: b.starts_at ? tehranStart(String(b.starts_at)) : null, ends_at: b.ends_at ? tehranEnd(String(b.ends_at)) : null });

function Banners() {
  const drawn = (v: Record<string, unknown>) => !v.image_only;
  return (
    <Crud<Schema["Banner"]> embedded id="b" title="بنرها" noun="بنر" endpoint="admin/banners/" need="content.manage" name={(b) => b.title} search="عنوان بنر" exportable={false} toValues={toValues} transform={transform}
      filters={[{ name: "position", label: "جای بنر", type: "select", options: POSITION }, { name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]}
      initial={{ position: "hero", theme: "blue", art: "none", is_active: true, sort_order: 0 }}
      columns={[
        { key: "title", header: "بنر", primary: true, cell: (b) => <span className="inline-flex items-center gap-3">{b.image ? <img src={b.image} alt="" className="h-11 w-18 rounded-lg object-cover" /> : <span className={`h-11 w-18 rounded-lg border ${b.theme === "orange" ? "bg-orange" : b.theme === "light" ? "bg-page" : "bg-navy"}`} />}<span>{b.title}{b.highlight && <span className="block text-xs font-normal text-muted">{b.highlight}</span>}</span></span> },
        { key: "position", header: "جای نمایش", cell: (b) => b.position_display }, { key: "link", header: "مقصد", cell: (b) => <bdi dir="ltr">{b.link || "-"}</bdi> }, { key: "order", header: "ترتیب", sort: "sort_order", cell: (b) => toFa(b.sort_order ?? 0) }, { key: "state", header: "وضعیت", cell: state },
      ]}
      fields={[
        { name: "position", label: "جای نمایش", type: "select", required: true, options: POSITION }, { name: "image_only", label: "تصویر آماده است؛ متن روی آن ننویس", type: "checkbox", hint: "برای بنری که گرافیست کامل طراحی کرده است." },
        { name: "title", label: "عنوان", required: true, hint: "در بنر آماده، متن جایگزین تصویر است." }, { name: "highlight", label: "بخش رنگی عنوان", showIf: drawn }, { name: "subtitle", label: "توضیح", type: "textarea", showIf: drawn },
        { name: "button_label", label: "متن دکمه", showIf: drawn }, { name: "link", label: "نشانی مقصد", ltr: true, hint: LINK_HINT },
        { name: "image", label: "تصویر", type: "image", hint: "عرض ۱۶۰۰ پیکسل یا بیشتر." }, { name: "mobile_image", label: "تصویر موبایل", type: "image", hint: "خالی یعنی همان تصویر اصلی." },
        { name: "theme", label: "رنگ زمینه", type: "select", required: true, options: THEME, showIf: drawn }, { name: "art", label: "طرح متحرک", type: "select", required: true, options: ART, showIf: drawn }, ...WHEN,
      ]} />
  );
}
function Notices() {
  return (
    <Crud<Schema["Notice"]> embedded id="n" title="اعلان‌ها" noun="اعلان" endpoint="admin/notices/" need="content.manage" name={(n) => n.text} search="متن اعلان" exportable={false} toValues={toValues} transform={transform} filters={[{ name: "is_active", label: "وضعیت", type: "select", options: ACTIVE }]} initial={{ is_active: true, sort_order: 0 }}
      columns={[{ key: "text", header: "متن", primary: true, cell: (n) => n.text }, { key: "link", header: "مقصد", cell: (n) => <bdi dir="ltr">{n.link || "-"}</bdi> }, { key: "order", header: "ترتیب", sort: "sort_order", cell: (n) => toFa(n.sort_order ?? 0) }, { key: "state", header: "وضعیت", cell: state }]}
      fields={[{ name: "text", label: "متن اعلان", required: true, wide: true, hint: "یک جملهٔ کوتاه." }, { name: "link", label: "نشانی مقصد", ltr: true, wide: true, hint: LINK_HINT }, ...WHEN]} />
  );
}
export function SiteContent() {
  const [tab, setTab] = useState<"banners" | "notices" | "motion">("banners");
  return (
    <>
      <PageHeader title="بنر و نوار اعلان" description="هرچه اینجا ذخیره شود همان لحظه روی صفحهٔ اصلی سایت می‌آید."><Button asChild variant="outline"><a href="/" target="_blank" rel="noopener"><ExternalLink />دیدن سایت</a></Button></PageHeader>
      <Tabs value={tab} onChange={setTab} items={[{ value: "banners", label: "بنرها" }, { value: "notices", label: "نوار اعلان" }, { value: "motion", label: "سرعت حرکت" }]} />
      {tab === "banners" ? <Banners /> : tab === "notices" ? <Notices /> : <SettingsForm endpoint="admin/home-settings/" />}
    </>
  );
}
