"use client";
import { useQuery } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import Link from "next/link";
import { FormDialog } from "@/components/auto-form";
import { Button } from "@/components/ui/button";
import { Card, Empty, ErrorState, Ltr, PageHeader, PageSkeleton, Status } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useState } from "react";
import { DOCUMENT_KINDS } from "../register-form";
import { useIsApproved } from "../cart";

type MyRegistration = { code: string; business_name: string; status: string; status_display: string; created_at: string; documents: Schema["CustomerDocument"][]; history: { to_status: string; label: string; note: string; created_at: string }[] };
const NEXT: Record<string, string> = {
  pending: "درخواست شما رسیده و در صف بررسی کارشناس فروش است. نتیجه را پیامک می‌کنیم.", under_review: "کارشناس فروش در حال بررسی مدارک شماست. اگر مدرکی کم باشد همین‌جا می‌نویسد.",
  approved: "حساب شما فعال است و می‌توانید سفارش بدهید.", rejected: "با این درخواست موافقت نشد. دلیل را در تاریخچه ببینید و در صورت نیاز مدرک تازه بفرستید.", suspended: "حساب شما موقتاً بسته است. با واحد فروش تماس بگیرید.",
};
export function RegistrationPage() {
  const approved = useIsApproved();
  const [adding, setAdding] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: ["my-registration"], queryFn: () => api<MyRegistration>("portal/registration/") });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="وضعیت ثبت‌نام" description={data.business_name}>{approved && <Button asChild><Link href="/portal">رفتن به داشبورد</Link></Button>}</PageHeader>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="grid gap-4">
          <Card><div className="flex flex-wrap items-center gap-3"><Status value={data.status} label={data.status_display} /><span className="text-sm text-muted">کد مشتری <Ltr>{data.code}</Ltr></span></div><p className="mt-3 text-title">{NEXT[data.status]}</p></Card>
          <Card title="مدارک" action={!approved && <Button variant="outline" size="sm" onClick={() => setAdding(true)}><FileUp />افزودن مدرک</Button>} flush>
            {data.documents.length === 0 ? <Empty title="مدرکی نفرستاده‌اید">{!approved && "تصویر کارت ملی و جواز کسب، بررسی را سریع‌تر می‌کند."}</Empty> : <ul className="divide-y">{data.documents.map((d) => <li key={d.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><span>{d.kind_display}<span className="block text-xs text-muted">{d.name}</span></span><a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-title underline underline-offset-4">دیدن فایل</a></li>)}</ul>}
          </Card>
        </div>
        <Card title="تاریخچه"><ol className="grid gap-4 text-sm">{data.history.map((h, i) => <li key={i} className="border-s-2 border-line ps-4"><p className="font-medium text-title">{h.label}</p>{h.note && <p>{h.note}</p>}<p className="text-xs text-muted">{formatDateTime(h.created_at)}</p></li>)}</ol></Card>
      </div>
      <FormDialog open={adding} onClose={() => setAdding(false)} title="افزودن مدرک" path="portal/registration/documents/" submitLabel="فرستادن مدرک" success="مدرک فرستاده شد." fields={[{ name: "kind", label: "نوع مدرک", type: "select", required: true, options: DOCUMENT_KINDS }, { name: "file", label: "فایل", type: "file", required: true }]} />
    </>
  );
}
