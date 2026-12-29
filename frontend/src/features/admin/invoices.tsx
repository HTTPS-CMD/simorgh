"use client";
import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/auto-form";
import { type Column, DataTable } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, NumberInput, Textarea } from "@/components/ui/controls";
import { ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { Dialog } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { InvoiceDetail, Schema } from "@/lib/api/types";
import { formatDate, formatDateTime, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { InvoiceActions, InvoiceView } from "../invoice-view";
import { DOCUMENT_TYPES } from "../portal/finance";
import { SOURCES } from "./sources";

export function Invoices() {
  const { money } = useMoney();
  const columns: Column<Schema["Invoice"]>[] = [{ key: "number", header: "شماره", primary: true, cell: (d) => <Ltr>{d.number}</Ltr> }, { key: "type", header: "نوع", cell: (d) => d.document_type_display }, { key: "customer", header: "مشتری", cell: (d) => d.customer_name }, { key: "order", header: "سفارش", cell: (d) => (d.order_number ? <Ltr>{d.order_number}</Ltr> : "-") }, { key: "date", header: "تاریخ", sort: "issued_on", cell: (d) => formatDate(d.issued_on) }, { key: "status", header: "وضعیت", cell: (d) => <Status value={d.status} label={d.status_display} /> }, { key: "pay", header: "پرداخت سفارش", cell: (d) => (d.payment_status ? <Status value={d.payment_status} label={d.payment_status_display} /> : "-"), hideOnMobile: true }, { key: "total", header: "مبلغ", sort: "total", end: true, cell: (d) => money(d.total) }];
  return <><PageHeader title="فاکتورها و اسناد" description="پیش‌فاکتور با تأیید سفارش و فاکتور فروش از صفحهٔ سفارش صادر می‌شود." /><DataTable endpoint="admin/invoices/" columns={columns} href={(d) => `/admin/invoices/${d.id}`} search="شماره سند، سفارش یا مشتری" empty="سندی صادر نشده است" filters={[{ name: "document_type", label: "نوع سند", type: "select", options: DOCUMENT_TYPES }, { name: "customer", label: "مشتری", type: "remote", source: SOURCES.customer }, { name: "issued_on__gte", label: "از تاریخ", type: "date" }, { name: "issued_on__lte", label: "تا تاریخ", type: "date" }]} /></>;
}
export function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const [dialog, setDialog] = useState<"share" | "credit" | "return" | null>(null);
  const [link, setLink] = useState<{ url: string; expires_at: string } | null>(null);
  const router = useRouter();
  const { data: d, error } = useQuery({ queryKey: ["invoice", id], queryFn: () => api<InvoiceDetail>(`admin/invoices/${id}/`) });
  if (error) return <ErrorState error={error} />;
  if (!d) return <PageSkeleton />;
  const correct = d.document_type === "sales" && can("invoices.return");
  return (
    <>
      <PageHeader title={d.document_type_display} crumbs={[{ label: "فاکتورها", href: "/admin/invoices" }, { label: toFa(d.number) }]} description={d.customer_name}>
        <InvoiceActions pdfPath={`admin/invoices/${id}/pdf/`} />{can("invoices.create") && <Button variant="outline" onClick={() => setDialog("share")}>لینک برای مشتری</Button>}{d.order && can("orders.view") && <Button asChild variant="ghost"><Link href={`/admin/orders/${d.order}`}>سفارش</Link></Button>}
        {correct && <><Button variant="outline" onClick={() => setDialog("return")}>برگشت از فروش</Button><Button variant="outline" onClick={() => setDialog("credit")}>اعتبارنامه</Button></>}
      </PageHeader>
      <InvoiceView doc={d} />
      {dialog === "share" && <FormDialog open onClose={() => setDialog(null)} title="لینک فاکتور برای مشتری" description="هرکس لینک را داشته باشد تا پایان اعتبار، سند را می‌بیند." path={`admin/invoices/${id}/share/`} submitLabel="ساخت لینک" success="لینک ساخته شد." initial={{ days: 14 }} onDone={(r: { url: string; expires_at: string }) => setLink(r)} fields={[{ name: "days", label: "اعتبار (روز)", type: "number", required: true, min: 1, max: 90 }, { name: "send", label: "پیامک لینک برای مشتری", type: "checkbox" }]} />}
      {dialog === "credit" && <FormDialog open onClose={() => setDialog(null)} title="صدور اعتبارنامه" description="مبلغ از بدهی مشتری کم می‌شود، بدون برگشت کالا." path={`admin/invoices/${id}/credit-note/`} success="اعتبارنامه صادر شد." onDone={(r: { id: number }) => router.push(`/admin/invoices/${r.id}`)} fields={[{ name: "amount", label: "مبلغ", type: "money", required: true, min: 1 }, { name: "note", label: "دلیل", type: "textarea", required: true }]} />}
      {dialog === "return" && <ReturnDialog doc={d} onClose={() => setDialog(null)} />}
      {link && <Dialog open onOpenChange={() => setLink(null)} title="لینک سند" size="sm" description={`تا ${formatDateTime(link.expires_at)} کار می‌کند.`}><p className="ltr rounded-lg bg-page p-3 text-sm break-all">{link.url}</p><Button className="mt-4" onClick={async () => { await navigator.clipboard.writeText(link.url); toast.success("کپی شد."); }}><Copy />کپی لینک</Button></Dialog>}
    </>
  );
}
function ReturnDialog({ doc, onClose }: { doc: InvoiceDetail; onClose: () => void }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState(true);
  const items = Object.entries(counts).filter(([, q]) => Number(q) > 0).map(([order_item, q]) => ({ order_item: Number(order_item), quantity: Number(q) }));
  const save = useAction(() => api<{ id: number }>(`admin/invoices/${doc.id}/return/`, { method: "POST", body: { items, note, restock } }), { success: "برگشت از فروش ثبت شد.", onDone: (r) => router.push(`/admin/invoices/${r.id}`) });
  return (
    <Dialog open onOpenChange={onClose} title="برگشت از فروش" description="برای هر کالا تعداد برگشتی را بنویسید.">
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <ul className="mb-4 divide-y">{doc.items.filter((i) => i.order_item).map((i) => <li key={i.id} className="flex items-center justify-between gap-4 py-2.5 text-sm"><span>{i.name}<span className="block text-xs text-muted">فروخته‌شده: {toFa(i.quantity)} {i.unit}</span></span><NumberInput aria-label={`تعداد برگشتی ${i.name}`} max={i.quantity} value={counts[i.order_item!] ?? ""} onChange={(q) => setCounts({ ...counts, [i.order_item!]: q })} className="w-24 text-center" /></li>)}</ul>
        <Field label="دلیل برگشت" required>{(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Checkbox className="mt-3" label="کالا سالم است و به موجودی برگردد" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
        <div className="mt-6 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>انصراف</Button><Button type="submit" loading={save.isPending} disabled={!items.length || !note.trim()}>ثبت برگشت</Button></div>
      </form>
    </Dialog>
  );
}
