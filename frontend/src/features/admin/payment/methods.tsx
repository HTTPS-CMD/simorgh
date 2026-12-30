"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CircleAlert, CircleCheck, CircleX, CreditCard, Landmark, Settings2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/copy";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, RemoteSelect, Switch } from "@/components/ui/controls";
import { Card, ErrorState, Ltr, PageHeader, PageSkeleton } from "@/components/ui/display";
import { api, type ApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { toEn } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney } from "@/lib/session";
import { SOURCES } from "../sources";

export type Method = Schema["PaymentMethod"];
const PAGE: Record<string, string> = { card_to_card: "/admin/payments/cards", paystar: "/admin/payments/paystar" };
const ICON = { card_to_card: CreditCard, paystar: Landmark } as Record<string, typeof CreditCard>;
export const useMethods = () => useQuery({ queryKey: ["payment-methods"], queryFn: () => api<Method[]>("admin/payment-methods/") });
const save = (code: string, body: object) => api<Method>(`admin/payment-methods/${code}/`, { method: "PATCH", body });

export function PaymentMethods() {
  const { data, error, refetch } = useMethods();
  const { money } = useMoney();
  const toggle = useAction(({ code, on }: { code: string; on: boolean }) => save(code, { is_enabled: on }), { success: "ذخیره شد." });
  const move = useAction(async ({ index, by }: { index: number; by: number }) => {
    const next = [...data!]; const [item] = next.splice(index, 1); next.splice(index + by, 0, item);
    await Promise.all(next.map((m, i) => save(m.code, { sort_order: i })));
  });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="روش‌های پرداخت" description="مشتری هنگام پرداخت سفارش فقط روش‌های فعال را می‌بیند، به همین ترتیب." />
      <ul className="surface divide-y">
        {data.map((m, i) => { const Icon = ICON[m.code] ?? CreditCard; return (
          <li key={m.code} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:p-6">
            <span className="flex flex-col"><Button variant="ghost" size="iconSm" aria-label={`بالا بردن ${m.title}`} disabled={i === 0 || move.isPending} onClick={() => move.mutate({ index: i, by: -1 })}><ArrowUp /></Button><Button variant="ghost" size="iconSm" aria-label={`پایین بردن ${m.title}`} disabled={i === data.length - 1 || move.isPending} onClick={() => move.mutate({ index: i, by: 1 })}><ArrowDown /></Button></span>
            <Icon className="size-7 shrink-0 text-navy" strokeWidth={1.5} aria-hidden />
            <div className="min-w-48 flex-1">
              <h2 className="text-base">{m.title}</h2><p className="text-sm text-muted">{m.description}</p>
              {(m.min_amount || m.max_amount) && <p className="nums text-sm text-muted">{m.min_amount && `از ${money(m.min_amount)}`} {m.max_amount && `تا ${money(m.max_amount)}`}</p>}
              {m.problems.length > 0 && <p className="mt-1.5 flex items-start gap-1.5 text-sm text-wait"><CircleAlert className="mt-1 size-4 shrink-0" aria-hidden />{m.problems.join(" ")}</p>}
            </div>
            <Switch checked={Boolean(m.is_enabled)} label={`فعال بودن ${m.title}`} hideLabel disabled={toggle.isPending || (!m.is_enabled && m.problems.length > 0)} onChange={(on) => toggle.mutate({ code: m.code, on })} />
            <Button asChild variant="outline"><Link href={PAGE[m.code]}><Settings2 />تنظیمات</Link></Button>
          </li>); })}
      </ul>
    </>
  );
}

/** Title, description and limits, the same for every method. Extra fields of one method come in as children. */
export function MethodForm({ method, children, values, onSaved }: { method: Method; children?: (error: (name: string) => string | undefined) => React.ReactNode; values?: object; onSaved?: () => void }) {
  const [form, setForm] = useState({ is_enabled: Boolean(method.is_enabled), title: method.title, description: method.description ?? "", min_amount: (method.min_amount ?? "").split(".")[0], max_amount: (method.max_amount ?? "").split(".")[0] });
  const [errors, setErrors] = useState<Record<string, unknown>>({});
  const set = (change: Partial<typeof form>) => setForm({ ...form, ...change });
  const run = useAction(() => save(method.code, { ...form, min_amount: form.min_amount || null, max_amount: form.max_amount || null, ...values }), { success: "ذخیره شد.", onDone: () => { setErrors({}); onSaved?.(); } });
  const error = (name: string) => { const e = errors[name]; return e ? String(Array.isArray(e) ? e.join(" ") : e) : undefined; };
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); run.mutate(undefined, { onError: (x) => setErrors((x as ApiError).fields ?? {}) }); }}>
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <div className="sm:col-span-full"><Switch checked={form.is_enabled} onChange={(is_enabled) => set({ is_enabled })} label="مشتری این روش را ببیند" />{error("is_enabled") && <p role="alert" className="text-sm text-bad">{error("is_enabled")}</p>}</div>
        <Field label="عنوان" required error={error("title")}>{(p) => <Input {...p} maxLength={60} value={form.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
        <Field label="توضیح کوتاه" error={error("description")}>{(p) => <Input {...p} maxLength={200} value={form.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <Field label="حداقل مبلغ" error={error("min_amount")}>{(p) => <MoneyInput {...p} value={form.min_amount} onChange={(min_amount) => set({ min_amount })} />}</Field>
        <Field label="حداکثر مبلغ" error={error("max_amount")}>{(p) => <MoneyInput {...p} value={form.max_amount} onChange={(max_amount) => set({ max_amount })} />}</Field>
        {children?.(error)}
      </div>
      <Button type="submit" loading={run.isPending} className="mt-6">ذخیرهٔ تنظیمات</Button>
    </form>
  );
}

type Check = { ok: boolean; steps: { key: string; label: string; ok: boolean; detail: string }[] };
const PLACES = [["iran", "سرور ایران", "سایت روی سروری داخل ایران است."], ["abroad", "سرور خارج", "سایت روی سروری بیرون از ایران است."]] as const;
export function PaystarSettings() {
  const { data, error, refetch } = useMethods();
  const method = data?.find((m) => m.code === "paystar");
  if (error) return <ErrorState error={error} retry={refetch} />;
  return <>{method ? <Paystar key={`${method.gateway_id_hint}${method.has_sign_key}`} method={method} /> : <PageSkeleton />}</>;
}
function Paystar({ method }: { method: Method }) {
  const [location, setLocation] = useState<string>(method.server_location ?? "iran");
  const [gateway, setGateway] = useState(""), [key, setKey] = useState("");
  const [account, setAccount] = useState(method.bank_account ? String(method.bank_account) : "");
  const test = useAction(() => api<Check>("admin/payment-methods/paystar/test/", { method: "POST" }));
  const urls = (method.base_urls ?? {}) as Record<string, string>;
  const ready = method.gateway_id_hint && method.has_sign_key;
  return (
    <>
      <PageHeader title="پی‌استار" description="پرداخت اینترنتی با کارت‌های شتاب. شناسهٔ درگاه و کلید امضا را از پنل پی‌استار بردارید." />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card title="تنظیمات درگاه">
          <MethodForm method={method} values={{ server_location: location, bank_account: account || null, ...(gateway && { gateway_id: gateway }), ...(key && { sign_key: key }) }} onSaved={() => { setGateway(""); setKey(""); }}>
            {(problem) => <>
              <Field label="شناسهٔ درگاه" required error={problem("gateway_id")} hint={method.gateway_id_hint ? "ذخیره شده است. فقط برای عوض کردن، شناسهٔ تازه بنویسید." : undefined}>{(p) => <Input {...p} dir="ltr" autoComplete="off" spellCheck={false} placeholder={method.gateway_id_hint} value={gateway} onChange={(e) => setGateway(toEn(e.target.value).trim())} />}</Field>
              <Field label="کلید امضا" required error={problem("sign_key")} hint={method.has_sign_key ? "رمزنگاری و ذخیره شده است و دیگر نمایش داده نمی‌شود." : "بعد از ذخیره دیگر نمایش داده نمی‌شود."}>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" placeholder={method.has_sign_key ? "••••••••" : ""} value={key} onChange={(e) => setKey(e.target.value.trim())} />}</Field>
              <Field label="حساب بانکی تسویه" required error={problem("bank_account")} hint="سند حسابداری پرداخت‌ها روی همین حساب ثبت می‌شود." className="sm:col-span-full">{(p) => <RemoteSelect {...p} source={SOURCES.bankAccount} value={account} onChange={setAccount} />}</Field>
              <fieldset className="sm:col-span-full"><legend className="mb-2 text-sm font-medium text-title">محل سرور سایت</legend>
                <div className="grid gap-3 sm:grid-cols-2">{PLACES.map(([value, label, note]) => <label key={value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4 transition-colors has-checked:border-navy has-checked:bg-navy/4 has-focus-visible:outline-2 has-focus-visible:outline-orange"><input type="radio" name="place" checked={location === value} onChange={() => setLocation(value)} className="mt-1 size-4.5 shrink-0 accent-navy" /><span className="min-w-0"><span className="block font-bold text-title">{label}</span><span className="block text-xs text-muted">{note}</span><bdi dir="ltr" className="mt-1.5 block text-xs break-all text-muted">{urls[value]}</bdi></span></label>)}</div>
                <p className="mt-2 text-xs text-muted">پرداخت‌هایی که شروع شده‌اند با همان نشانی اول تمام می‌شوند.</p>
              </fieldset>
            </>}
          </MethodForm>
        </Card>
        <div className="grid gap-6">
          <Card title="نشانی بازگشت"><p className="mb-3 text-sm text-muted">اگر پنل پی‌استار نشانی بازگشت خواست، همین را وارد کنید.</p><p className="mb-3 rounded-xl bg-page px-3 py-2.5 text-sm break-all"><Ltr>{method.callback_url}</Ltr></p><CopyButton text={method.callback_url ?? ""} label="کپی نشانی" /></Card>
          <Card title="آزمایش اتصال">
            <p className="mb-4 text-sm text-muted">با تنظیمات ذخیره‌شده از پی‌استار سؤال می‌کند. هیچ مبلغی جابه‌جا نمی‌شود.</p>
            <Button variant="navy" loading={test.isPending} disabled={!ready} onClick={() => test.mutate()}>آزمایش اتصال</Button>
            {!ready && <p className="mt-2 text-xs text-muted">اول شناسهٔ درگاه و کلید امضا را ذخیره کنید.</p>}
            <div aria-live="polite">{test.data && <ul className="mt-5 grid gap-3 border-t border-line pt-4">{test.data.steps.map((s) => <li key={s.key} className="flex items-start gap-2.5 text-sm">{s.ok ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-ok" aria-label="درست" /> : <CircleX className="mt-0.5 size-5 shrink-0 text-bad" aria-label="خطا" />}<span className="min-w-0"><span className={cn("block font-medium", s.ok ? "text-title" : "text-bad")}>{s.label}</span>{s.detail && <span className="block break-words text-muted">{s.detail}</span>}</span></li>)}</ul>}</div>
          </Card>
        </div>
      </div>
    </>
  );
}
