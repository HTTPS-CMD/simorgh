"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Controller, type FieldValues, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { api, ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { toEn, toFa } from "@/lib/format";
import { Button } from "./ui/button";
import { Checkbox, DateInput, Field, FileInput, Input, MoneyInput, NumberInput, OtpInput, PasswordInput, RemoteMultiSelect, RemoteSelect, type RemoteSource, Select, Textarea } from "./ui/controls";
import { Dialog } from "./ui/overlay";

type Base = { name: string; label: string; required?: boolean; hint?: string; wide?: boolean; /** A link on the row of the label. */ aside?: React.ReactNode; showIf?: (values: Record<string, unknown>) => boolean };
export type FormField = Base & (
  | { type?: "text" | "textarea" | "password" | "mobile" | "email" | "date"; ltr?: boolean; min?: number; max?: number; autoComplete?: string }
  | { type: "number" | "money" | "decimal"; min?: number; max?: number }
  | { type: "select"; options: readonly (readonly [string, string])[] }
  | { type: "remote"; source: RemoteSource; initialLabel?: string }
  | { type: "remotes"; source: RemoteSource; labels?: Record<string, string> }
  | { type: "checkbox" }
  | { type: "otp" }
  | { type: "file"; accept?: string }
  | { type: "image" }
);
export type Values = Record<string, unknown>;

export const isMobile = (v: string) => /^09\d{9}$/.test(v);
export function isNationalId(v: string) {
  if (!/^\d{10}$/.test(v) || /^(\d)\1{9}$/.test(v)) return false;
  const sum = [...v.slice(0, 9)].reduce((s, d, i) => s + Number(d) * (10 - i), 0) % 11;
  return Number(v[9]) === (sum < 2 ? sum : 11 - sum);
}

function ruleFor(f: FormField) {
  const missing = `«${f.label}» را وارد کنید.`;
  switch (f.type) {
    case "checkbox": return z.boolean();
    case "file": return f.required ? z.instanceof(File, { message: "یک فایل انتخاب کنید." }) : z.instanceof(File).nullable();
    case "remotes": return f.required ? z.array(z.string()).min(1, "دست‌کم یک مورد را انتخاب کنید.") : z.array(z.string());
    case "image": return z.string().nullable();
    default: {
      let rule = z.string();
      if (f.required) rule = rule.trim().min(1, f.type === "select" || f.type === "remote" || f.type === "date" ? `«${f.label}» را انتخاب کنید.` : missing);
      const checks = rule.superRefine((value, ctx) => {
        if (!value) return;
        const fail = (message: string) => ctx.addIssue({ code: "custom", message });
        if (f.type === "mobile" && !isMobile(value)) fail("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.");
        if (f.type === "otp" && !/^\d{6}$/.test(value)) fail("هر شش رقم کد را وارد کنید.");
        if (f.type === "email" && !z.email().safeParse(value).success) fail("نشانی ایمیل درست نیست.");
        if (f.type === "decimal" && !/^\d+(\.\d+)?$/.test(value)) fail("یک عدد وارد کنید.");
        if ((f.type === "number" || f.type === "decimal" || f.type === "money") && f.min !== undefined && Number(value) < f.min) fail(f.type === "money" ? "مبلغ باید بیشتر از صفر باشد." : `کمترین مقدار ${f.min.toLocaleString("fa-IR")} است.`);
        if ((f.type === "number" || f.type === "decimal") && f.max !== undefined && Number(value) > f.max) fail(`بیشترین مقدار ${f.max.toLocaleString("fa-IR")} است.`);
        if ((f.type === undefined || f.type === "text" || f.type === "password" || f.type === "textarea") && f.min && value.length < f.min) fail(`دست‌کم ${f.min.toLocaleString("fa-IR")} نویسه لازم است.`);
      });
      return checks;
    }
  }
}
const blank = (f: FormField) => (f.type === "checkbox" ? false : f.type === "file" || f.type === "image" ? null : f.type === "remotes" ? [] : "");
const normalize = (f: FormField, value: unknown) => (value === undefined || value === null ? blank(f) : f.type === "remotes" ? (value as unknown[]).map(String) : f.type === "checkbox" ? Boolean(value) : f.type === "image" || f.type === "file" ? value : f.type === "money" || f.type === "number" ? String(value).split(".")[0] : String(value));

/** Turns form values into a JSON body (or FormData when a file is present). */
export function toBody(fields: FormField[], values: Values, multipart?: boolean): Values | FormData {
  const body: Values = {};
  for (const f of fields) {
    if (f.showIf && !f.showIf(values)) continue;
    const v = values[f.name];
    if (f.type === "remotes") body[f.name] = (v as string[]).map(Number);
    else if (f.type === "number") body[f.name] = v === "" ? null : Number(v);
    else if (["remote", "date", "money", "decimal"].includes(f.type ?? "") && v === "") body[f.name] = null;
    else body[f.name] = v;
  }
  if (!multipart && !fields.some((f) => f.type === "file")) return body;
  const form = new FormData();
  for (const [k, v] of Object.entries(body)) if (v !== null && v !== undefined && v !== "") form.append(k, v instanceof File ? v : String(v));
  return form;
}

type AutoFormProps = {
  fields: FormField[]; initial?: Values; submitLabel: string; onSubmit: (values: Values) => Promise<unknown>; onCancel?: () => void; columns?: 1 | 2; children?: React.ReactNode; check?: (values: Values) => Record<string, string> | null;
  footer?: string; /** Told when sending starts and how it ended. */ onPhase?: (phase: "busy" | "error" | "done") => void;
};
const waitText = (s: number) => (s > 90 ? `${toFa(Math.ceil(s / 60))} دقیقهٔ` : `${toFa(s)} ثانیهٔ`);
const noSubscription = () => () => {};
export function AutoForm({ fields, initial = {}, submitLabel, onSubmit, onCancel, columns = 2, children, check, footer, onPhase }: AutoFormProps) {
  const [failure, setFailure] = useState("");
  // After too many attempts the button waits for as long as the server asked.
  const [wait, setWait] = useState(0), waiting = wait > 0;
  useEffect(() => { if (!waiting) return; const t = setInterval(() => setWait((s) => s - 1), 1000); return () => clearInterval(t); }, [waiting]);
  const [node, setNode] = useState<HTMLFormElement | null>(null);
  // Until the page is interactive, typed values would be lost, so the fields wait.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const showFirstError = () => setTimeout(() => node?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(), 60);
  const form = useForm<FieldValues>({
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, normalize(f, initial[f.name])])),
    resolver: async (values, context, options) => {
      const shown = fields.filter((f) => !f.showIf || f.showIf(values));
      const result = await zodResolver(z.object(Object.fromEntries(shown.map((f) => [f.name, ruleFor(f)]))))(values, context, options as never);
      const extra = Object.keys(result.errors).length ? null : check?.(values);
      return extra ? { values: {}, errors: Object.fromEntries(Object.entries(extra).map(([k, message]) => [k, { type: "check", message }])) } : { ...result, values: Object.keys(result.errors).length ? {} : values } as never;
    },
  });
  const values = useWatch({ control: form.control });
  const submit = form.handleSubmit(async (data) => {
    setFailure("");
    onPhase?.("busy");
    try {
      await onSubmit(data);
      onPhase?.("done");
    } catch (error) {
      onPhase?.("error");
      const e = error as ApiError;
      if (e.status === 429) return setWait(e.retryAfter || 60);
      let placed = false;
      for (const [name, detail] of Object.entries(e.fields ?? {})) {
        if (fields.some((f) => f.name === name)) {
          form.setError(name, { message: String(Array.isArray(detail) ? detail[0] : detail) });
          placed = true;
        }
      }
      if (placed) showFirstError();
      else setFailure(e.message);
    }
  }, showFirstError);
  return (
    <form ref={setNode} method="post" onSubmit={submit} noValidate>
      <fieldset disabled={!ready} className="contents">
      <div className={cn("grid gap-x-5 gap-y-4", columns === 2 && "sm:grid-cols-2")}>
        {fields.map((f) => {
          if (f.showIf && !f.showIf(values)) return null;
          const wide = f.wide || f.type === "textarea" || f.type === "remotes";
          return (
            <Controller key={f.name} name={f.name} control={form.control} render={({ field, fieldState }) => f.type === "checkbox" ? (
              <div className={cn("self-end", wide && "sm:col-span-full")}><Checkbox label={f.label} checked={Boolean(field.value)} onChange={(e) => field.onChange(e.target.checked)} className="min-h-11" />{f.hint && <p className="text-xs text-muted">{f.hint}</p>}</div>
            ) : (
              <Field label={f.label} aside={f.aside} required={f.required} error={fieldState.error?.message} hint={f.hint} className={wide ? "sm:col-span-full" : ""}>
                {(a11y) => <FieldControl field={f} a11y={a11y} value={field.value as never} onChange={field.onChange} />}
              </Field>
            )} />
          );
        })}
      </div>
      {children}
      {failure && !waiting && <p role="alert" className="mt-4 animate-in rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">{failure}</p>}
      {waiting && <p role="alert" className="mt-4 animate-in rounded-lg bg-wait-soft px-4 py-3 text-sm text-wait">تعداد تلاش‌ها زیاد شد. <span aria-hidden>{waitText(wait)} دیگر</span><span className="sr-only">کمی بعد</span> دوباره امتحان کنید.</p>}
      {footer && <p className="mt-4 text-xs text-muted">{footer}</p>}
      <div className={cn("mt-6 flex gap-2", onCancel && "justify-end")}>
        {onCancel && <Button variant="outline" onClick={onCancel}>انصراف</Button>}
        <Button type="submit" className={cn(!onCancel && columns === 1 && "w-full")} loading={form.formState.isSubmitting} disabled={waiting}>{submitLabel}</Button>
      </div>
      </fieldset>
    </form>
  );
}

type Control = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };
function FieldControl({ field: f, a11y, value, onChange }: { field: FormField; a11y: Control; value: never; onChange: (v: unknown) => void }) {
  switch (f.type) {
    case "textarea": return <Textarea {...a11y} value={value} onChange={(e) => onChange(e.target.value)} />;
    case "password": return <PasswordInput {...a11y} value={value} autoComplete={f.autoComplete ?? "new-password"} onChange={(e) => onChange(toEn(e.target.value))} />;
    case "mobile": return <Input {...a11y} value={value} dir="ltr" inputMode="tel" autoComplete={f.autoComplete ?? "tel"} maxLength={14} className="text-end" placeholder="09123456789" onChange={(e) => onChange(toEn(e.target.value).replace(/\D/g, ""))} />;
    case "otp": return <OtpInput {...a11y} value={value} onChange={onChange} />;
    case "email": return <Input {...a11y} type="email" value={value} dir="ltr" autoComplete="email" onChange={(e) => onChange(e.target.value.trim())} />;
    case "date": return <DateInput {...a11y} value={value} onChange={onChange} />;
    case "number": return <NumberInput {...a11y} value={value} onChange={onChange} />;
    case "decimal": return <Input {...a11y} value={value} inputMode="decimal" onChange={(e) => onChange(toEn(e.target.value).replace("٫", ".").replace(/[^\d.]/g, ""))} />;
    case "money": return <MoneyInput {...a11y} value={value} onChange={onChange} />;
    case "select": return <Select {...a11y} value={value} onChange={(e) => onChange(e.target.value)}><option value="" disabled={f.required}>انتخاب کنید</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>;
    case "remote": return <RemoteSelect {...a11y} source={f.source} value={value} onChange={onChange} initialLabel={f.initialLabel} clearable={!f.required} />;
    case "remotes": return <RemoteMultiSelect {...a11y} source={f.source} value={value} onChange={onChange} labels={f.labels} />;
    case "file": return <FileInput {...a11y} value={value} onChange={onChange} accept={f.accept} />;
    case "image": return <ImageInput {...a11y} value={value} onChange={onChange} />;
    case "checkbox": return null;
    default: return <Input {...a11y} value={value} dir={f.ltr ? "ltr" : undefined} autoComplete={f.autoComplete} onChange={(e) => onChange(f.ltr ? toEn(e.target.value) : e.target.value)} />;
  }
}

export const fileId = (url: string) => url.replace(/\/$/, "").split("/").pop()!;
export async function uploadImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return api<{ id: string; url: string }>("admin/uploads/", { method: "POST", body: form });
}
/** The value is the public URL of an uploaded image; the API accepts it back as an id. */
export function ImageInput({ value, onChange, ...props }: Partial<Control> & { value: string | null; onChange: (v: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange((await uploadImage(file)).url);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-3">
      {value && <img src={value} alt="" className="size-14 rounded-lg border bg-card object-contain" />}
      <div className="flex-1"><FileInput {...props} value={null} onChange={pick} accept="image/jpeg,image/png,image/webp" disabled={busy} />{busy && <p className="mt-1 text-xs text-muted" role="status">در حال بارگذاری…</p>}</div>
      {value && <Button variant="ghost" size="sm" onClick={() => onChange(null)}>حذف</Button>}
    </div>
  );
}

/** Create or edit a record in a dialog. */
export function FormDialog({ open, onClose, title, description, fields, initial, path, method = "POST", submitLabel = "ذخیره", success = "ذخیره شد.", transform, onDone, size, multipart, idempotencyKey, extra, ...form }: {
  open: boolean; onClose: () => void; title: string; description?: string; path: string; method?: "POST" | "PATCH" | "PUT"; submitLabel?: string; success?: string; size?: "sm" | "md" | "lg";
  transform?: (body: Values) => unknown; onDone?: (result: never) => void; multipart?: boolean; idempotencyKey?: string; /** Fixed values sent with the form. */ extra?: Record<string, string | number | boolean>;
} & Pick<AutoFormProps, "fields" | "initial" | "columns" | "check" | "footer">) {
  const client = useQueryClient();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={title} description={description} size={size ?? (fields.length > 4 ? "lg" : "sm")}>
      <AutoForm {...form} columns={form.columns ?? (fields.length > 4 ? 2 : 1)} fields={fields} initial={initial} submitLabel={submitLabel} onCancel={onClose}
        onSubmit={async (values) => {
          const body = toBody(fields, values, multipart);
          for (const [k, v] of Object.entries(extra ?? {})) {
            if (body instanceof FormData) body.append(k, String(v));
            else body[k] = v;
          }
          const result = await api(path, { method, body: transform && !(body instanceof FormData) ? transform(body) : body, idempotencyKey });
          toast.success(success);
          onClose();
          onDone?.(result as never);
          await client.invalidateQueries();
        }} />
    </Dialog>
  );
}
