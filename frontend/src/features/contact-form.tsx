"use client";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { AutoForm } from "@/components/auto-form";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  if (sent) return <div role="status" className="rounded-xl bg-ok-soft p-8"><CircleCheck className="size-8 text-ok" aria-hidden /><h2 className="mt-3 text-xl">پیام شما ثبت شد</h2><p className="mt-1">واحد فروش آن را می‌خواند و با شما تماس می‌گیرد.</p><Button variant="outline" className="mt-5" onClick={() => setSent(false)}>فرستادن پیام دیگر</Button></div>;
  return <AutoForm submitLabel="فرستادن پیام" onSubmit={async (v) => { await api("public/contact/", { method: "POST", body: v }); setSent(true); }}
    fields={[{ name: "name", label: "نام", required: true, autoComplete: "name" }, { name: "mobile", label: "موبایل", type: "mobile", required: true }, { name: "subject", label: "موضوع", required: true, wide: true }, { name: "message", label: "متن پیام", type: "textarea", required: true }]} />;
}
