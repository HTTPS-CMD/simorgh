"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm, type FormField, isNationalId, toBody, type Values } from "@/components/auto-form";
import { FileInput } from "@/components/ui/controls";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { SESSION_KEY } from "@/lib/session";

export const DOCUMENT_KINDS = [["identity", "کارت ملی"], ["license", "جواز کسب"], ["store_photo", "عکس فروشگاه یا تعمیرگاه"], ["other", "مدرک دیگر"]] as const;
export const registrationFields = (provinces: { id: number; name: string }[]): FormField[] => [
  { name: "requested_type", label: "نوع همکاری", type: "select", required: true, options: [["retailer", "فروشندهٔ لوازم یدکی"], ["technician", "تعمیرکار یا مرکز فنی"]] },
  { name: "full_name", label: "نام و نام خانوادگی", required: true, autoComplete: "name" },
  { name: "business_name", label: "نام فروشگاه یا تعمیرگاه", required: true, autoComplete: "organization" },
  { name: "activity_type", label: "زمینهٔ فعالیت", required: true, hint: "مثلاً لوازم یدکی خودروهای داخلی" },
  { name: "mobile", label: "موبایل", type: "mobile", required: true, hint: "با همین شماره وارد پنل می‌شوید." },
  { name: "phone", label: "تلفن ثابت", ltr: true },
  { name: "national_id", label: "کد ملی", required: true, ltr: true },
  { name: "email", label: "ایمیل", type: "email" },
  { name: "province", label: "استان", type: "select", required: true, options: provinces.map((p) => [String(p.id), p.name] as const) },
  { name: "city", label: "شهر", required: true },
  { name: "address", label: "نشانی", type: "textarea", required: true },
  { name: "postal_code", label: "کد پستی", ltr: true },
  { name: "password", label: "رمز عبور پنل", type: "password", required: true, min: 8, hint: "دست‌کم ۸ نویسه، ترکیب حرف و عدد" },
  { name: "description", label: "توضیحات", type: "textarea" },
];
export const checkRegistration = (v: Values): Record<string, string> | null => {
  if (!isNationalId(String(v.national_id))) return { national_id: "کد ملی درست نیست. ۱۰ رقم را دوباره بررسی کنید." };
  if (v.postal_code && !/^\d{10}$/.test(String(v.postal_code))) return { postal_code: "کد پستی ۱۰ رقم است." };
  return null;
};

export function RegisterForm({ provinces }: { provinces: Schema["Province"][] }) {
  const router = useRouter();
  const client = useQueryClient();
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const fields = registrationFields(provinces);
  return (
    <AutoForm fields={fields} submitLabel="ثبت درخواست همکاری" check={checkRegistration}
      onSubmit={async (values) => {
        await api("public/register/", { method: "POST", body: toBody(fields, values) });
        await api("auth/login/", { method: "POST", body: { mobile: values.mobile, password: values.password } });
        const failed: string[] = [];
        for (const [kind, label] of DOCUMENT_KINDS) {
          const file = files[kind];
          if (!file) continue;
          const form = new FormData();
          form.append("kind", kind);
          form.append("file", file);
          await api("portal/registration/documents/", { method: "POST", body: form }).catch((e: Error) => failed.push(`${label}: ${e.message}`));
        }
        if (failed.length) toast.error(`درخواست ثبت شد ولی این مدارک بارگذاری نشد. ${failed.join(" ")}`, { duration: 12_000 });
        else toast.success("درخواست همکاری شما ثبت شد.");
        await client.invalidateQueries({ queryKey: SESSION_KEY });
        router.push("/portal/registration");
      }}>
      <fieldset className="mt-8 border-t pt-6">
        <legend className="float-start mb-1 w-full text-lg font-bold text-title">تصویر مدارک</legend>
        <p className="mb-4 text-sm text-muted">JPG، PNG یا PDF تا ۸ مگابایت. اگر الان آماده نیست، بعداً از پنل بفرستید.</p>
        <div className="grid gap-4 sm:grid-cols-2">{DOCUMENT_KINDS.map(([kind, label]) => <div key={kind}><span className="mb-1.5 block text-sm font-medium text-title">{label}</span><FileInput value={files[kind] ?? null} onChange={(file) => setFiles((f) => ({ ...f, [kind]: file }))} /></div>)}</div>
      </fieldset>
    </AutoForm>
  );
}
