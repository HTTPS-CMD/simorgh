"use client";
import { FileDown, Printer } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Mark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Ltr } from "@/components/ui/display";
import { download } from "@/lib/api/client";
import type { InvoiceDetail } from "@/lib/api/types";
import { formatDate, formatNumber, toFa } from "@/lib/format";
import { useMoney } from "@/lib/session";

export function InvoiceActions({ pdfPath }: { pdfPath: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <><Button variant="outline" onClick={() => window.print()}><Printer />چاپ</Button>
      <Button variant="outline" loading={busy} onClick={async () => { setBusy(true); try { await download(pdfPath); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } }}>{!busy && <FileDown />}دانلود PDF</Button></>
  );
}

export function InvoiceView({ doc }: { doc: InvoiceDetail }) {
  const { money, unitLabel } = useMoney();
  const c = doc.company, b = doc.customer_data;
  const party = (rows: [string, string | undefined][]) => rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="shrink-0 text-muted">{k}:</dt><dd>{toFa(v!)}</dd></div>);
  const totals: [string, string | undefined][] = [["جمع کالا", doc.subtotal], ["تخفیف", doc.discount_total], [`مالیات (${formatNumber(doc.tax_rate)}٪)`, doc.tax_total], ["هزینهٔ حمل", doc.shipping_cost]];
  return (
    <article className="mx-auto max-w-4xl rounded-xl border bg-card p-5 text-sm sm:p-10 print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-5 border-b-2 border-navy pb-5">
        <div className="flex items-center gap-3">{c.logo ? <img src={c.logo.startsWith("/") ? c.logo : `/api/files/${c.logo}/`} alt="" className="h-12" /> : <Mark className="size-11 text-title" />}<div><p className="text-lg font-bold text-title">{c.legal_name || c.name}</p><p className="text-xs text-muted">{doc.document_type_display}</p></div></div>
        <dl className="grid gap-1 text-end"><div><dt className="inline text-muted">شماره: </dt><dd className="inline font-bold text-title"><Ltr>{doc.number}</Ltr></dd></div><div><dt className="inline text-muted">تاریخ: </dt><dd className="inline">{formatDate(doc.issued_on)}</dd></div>{doc.order_number && <div><dt className="inline text-muted">سفارش: </dt><dd className="inline"><Ltr>{doc.order_number}</Ltr></dd></div>}{doc.original_number && <div><dt className="inline text-muted">سند اصلی: </dt><dd className="inline"><Ltr>{doc.original_number}</Ltr></dd></div>}</dl>
      </header>
      {doc.status === "superseded" && <p className="mt-4 rounded-lg bg-wait-soft px-4 py-2 text-wait">این سند با نسخهٔ تازه‌تری جایگزین شده است.</p>}
      <div className="grid gap-6 py-5 sm:grid-cols-2">
        <section><h2 className="mb-2 text-sm">فروشنده</h2><dl className="grid gap-1">{party([["نام", c.legal_name || c.name], ["شناسه ملی", c.national_id], ["کد اقتصادی", c.economic_code], ["شماره ثبت", c.registration_number], ["تلفن", c.phone], ["نشانی", c.address], ["کد پستی", c.postal_code]])}</dl></section>
        <section><h2 className="mb-2 text-sm">خریدار</h2><dl className="grid gap-1">{party([["نام", b.business_name], ["مسئول", b.name], ["کد مشتری", b.code], ["کد ملی", b.national_id], ["موبایل", b.mobile], ["نشانی", [b.province, b.city, b.address].filter(Boolean).join("، ")], ["کد پستی", b.postal_code]])}</dl></section>
      </div>
      {doc.items.length > 0 && (
        <div className="overflow-x-auto"><table className="nums w-full min-w-[36rem] text-start">
          <thead><tr className="bg-page text-xs text-muted">{["ردیف", "شرح کالا", "تعداد", `قیمت واحد (${unitLabel})`, "تخفیف واحد", `مبلغ (${unitLabel})`].map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${i > 1 ? "text-end" : "text-start"}`}>{h}</th>)}</tr></thead>
          <tbody>{doc.items.map((i, n) => <tr key={i.id} className="border-b"><td className="px-3 py-2.5">{toFa(n + 1)}</td><td className="px-3 py-2.5 text-title">{i.name}<span className="block text-xs text-muted"><Ltr>{i.sku}</Ltr></span></td><td className="px-3 text-end">{formatNumber(i.quantity)} {i.unit}</td><td className="px-3 text-end">{money(i.list_price, false)}</td><td className="px-3 text-end">{Number(i.unit_discount) ? money(i.unit_discount, false) : "-"}</td><td className="px-3 text-end">{money(i.line_total, false)}</td></tr>)}</tbody>
        </table></div>
      )}
      <dl className="nums ms-auto mt-5 grid max-w-sm gap-1.5">
        {doc.items.length > 0 && totals.filter(([, v]) => v && Number(v)).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{money(v, false)}</dd></div>)}
        <div className="flex justify-between border-t-2 border-navy pt-2 text-base font-bold text-title"><dt>مبلغ نهایی</dt><dd>{money(doc.total)}</dd></div>
        {doc.document_type === "sales" && doc.amount_due !== null && <div className="flex justify-between"><dt className="text-muted">ماندهٔ قابل پرداخت سفارش</dt><dd>{money(doc.amount_due)}</dd></div>}
      </dl>
      {doc.note && <p className="mt-5 border-t pt-4">{toFa(doc.note)}</p>}
      {c.footer && <p className="mt-4 text-xs whitespace-pre-line text-muted">{c.footer}</p>}
      {doc.document_type === "proforma" && <p className="mt-4 text-xs text-muted">پیش‌فاکتور سند فروش نیست و مبلغ آن پس از تأیید سفارش قطعی می‌شود.</p>}
      {doc.corrections.length > 0 && <section className="mt-5 border-t pt-4"><h2 className="mb-1 text-sm">اسناد اصلاحی</h2>{doc.corrections.map((x) => <p key={x.id}>{x.type} <Ltr>{x.number}</Ltr>، {money(x.total)}</p>)}</section>}
    </article>
  );
}
