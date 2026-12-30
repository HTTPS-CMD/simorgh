"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Monitor, Pencil, Plus, Smartphone, Trash2 } from "lucide-react";
import { useState } from "react";
import { BankCard } from "@/components/bank-card";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, RemoteSelect, Select, Switch, Textarea } from "@/components/ui/controls";
import { Badge, Card, Empty, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { CardPanel } from "@/features/checkout/card-panel";
import { api, type ApiError } from "@/lib/api/client";
import type { Page, Schema } from "@/lib/api/types";
import { cardDigits, cleanIban, groupCard, groupIban, isCard, isIban } from "@/lib/bank";
import { cn } from "@/lib/cn";
import { useAction } from "@/lib/mutate";
import { SOURCES } from "../sources";
import { MethodForm, useMethods } from "./methods";

type Item = Schema["PaymentCard"];
type Bank = { code: string; name: string; prefixes: string[] };
const STYLES = [["brand", "رنگ اصلی"], ["accent", "رنگ دوم"], ["light", "روشن"], ["custom", "دلخواه"]] as const;

export function CardToCard() {
  const methods = useMethods(), method = methods.data?.find((m) => m.code === "card_to_card");
  const cards = useQuery({ queryKey: ["payment-cards"], queryFn: () => api<Page<Item>>("admin/payment-cards/", { params: { page_size: 100 } }) });
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const remove = useAction((id: number) => api(`admin/payment-cards/${id}/`, { method: "DELETE" }), { success: "کارت حذف شد." });
  const reorder = useAction((ids: number[]) => api("admin/payment-cards/reorder/", { method: "POST", body: { ids } }));
  const error = methods.error ?? cards.error;
  if (error) return <ErrorState error={error} retry={() => { void methods.refetch(); void cards.refetch(); }} />;
  if (!method || !cards.data) return <PageSkeleton />;
  if (editing) return <Editor item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />;
  const list = cards.data.results, ids = list.map((c) => c.id);
  const move = (i: number, by: number) => { const next = [...ids]; [next[i], next[i + by]] = [next[i + by], next[i]]; reorder.mutate(next); };
  return (
    <>
      <PageHeader title="کارت به کارت" description="مشتری به یکی از این کارت‌ها واریز می‌کند و رسید می‌فرستد. پرداخت فقط با تأیید شما ثبت می‌شود."><Button onClick={() => setEditing("new")}><Plus />افزودن کارت</Button></PageHeader>
      <div className="grid gap-6">
        {list.length === 0 ? <Card><Empty title="هنوز کارتی ثبت نشده است">تا کارتی نباشد، این روش به مشتری نشان داده نمی‌شود.<span className="mt-4 block"><Button onClick={() => setEditing("new")}><Plus />افزودن اولین کارت</Button></span></Empty></Card> : (
          <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(19rem,1fr))]">
            {list.map((c, i) => (
              <li key={c.id} className="max-w-[25rem]">
                <div className={cn("transition-opacity", !c.is_active && "opacity-45")}><BankCard card={{ ...c, iban: c.iban ?? "" }} /></div>
                <div className="mt-2 flex items-center gap-1">
                  <Button variant="ghost" size="icon" aria-label="جلوتر" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}><ArrowRight /></Button><Button variant="ghost" size="icon" aria-label="عقب‌تر" disabled={i === list.length - 1 || reorder.isPending} onClick={() => move(i, 1)}><ArrowLeft /></Button>
                  {!c.is_active && <Badge>غیرفعال</Badge>}
                  <span className="ms-auto flex"><Button variant="ghost" size="icon" aria-label={`ویرایش کارت ${c.number.slice(-4)}`} onClick={() => setEditing(c)}><Pencil /></Button><ConfirmButton variant="ghost" size="icon" className="text-muted hover:text-bad" title="حذف کارت" description="کارت از صفحهٔ پرداخت برداشته می‌شود. پرداخت‌های قبلی و پرداخت‌هایی که شروع شده‌اند می‌مانند." confirmLabel="حذف کارت" danger onConfirm={() => remove.mutateAsync(c.id)}><Trash2 aria-label={`حذف کارت ${c.number.slice(-4)}`} /></ConfirmButton></span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Card title="تنظیمات این روش"><MethodForm key={String(method.is_enabled)} method={method} /></Card>
      </div>
    </>
  );
}

function Editor({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const banks = useQuery({ queryKey: ["banks"], queryFn: () => api<Bank[]>("admin/payment-cards/banks/"), staleTime: Infinity }).data ?? [];
  const [form, setForm] = useState({ number: item?.number ?? "", holder_name: item?.holder_name ?? "", iban: (item?.iban ?? "").replace(/^IR/, ""), style: String(item?.style ?? "brand"), color: item?.color || "#1b4d5c", is_active: item?.is_active ?? true,
    instructions: item?.instructions ?? "", deadline: String(item?.deadline_minutes ?? 60), bank_account: item ? String(item.bank_account) : "" });
  const [bank, setBank] = useState<string>(item?.bank ?? "");  // empty: follow the card number
  const [errors, setErrors] = useState<Record<string, unknown>>({});
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const set = (change: Partial<typeof form>) => { setForm({ ...form, ...change }); setErrors(Object.fromEntries(Object.entries(errors).filter(([k]) => !(k in change)))); };
  const found = form.number.length >= 6 ? (banks.find((b) => b.prefixes.includes(form.number.slice(0, 6)))?.code ?? "other") : "";
  const code = bank || found, bankName = banks.find((b) => b.code === code)?.name ?? "";
  const run = useAction(() => api(item ? `admin/payment-cards/${item.id}/` : "admin/payment-cards/", { method: item ? "PATCH" : "POST", body: { number: form.number, holder_name: form.holder_name, bank: code || "other", iban: form.iban ? `IR${form.iban}` : "", style: form.style, color: form.style === "custom" ? form.color : "", is_active: form.is_active, instructions: form.instructions, deadline_minutes: Number(form.deadline), bank_account: form.bank_account || null } }), { success: item ? "کارت ذخیره شد." : "کارت اضافه شد.", onDone: onClose, quiet: true });
  const error = (name: string) => { const e = errors[name]; return e ? String(Array.isArray(e) ? e[0] : e) : undefined; };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const node = e.currentTarget, wrong: Record<string, string> = {};
    if (!isCard(form.number)) wrong.number = "شماره کارت درست نیست. ۱۶ رقم روی کارت را دوباره بررسی کنید.";
    if (form.iban && !isIban(form.iban)) wrong.iban = "شبا درست نیست. ۲۴ رقم بعد از IR را بررسی کنید.";
    if (!form.holder_name.trim()) wrong.holder_name = "نام صاحب کارت را بنویسید.";
    if (!form.bank_account) wrong.bank_account = "حساب بانکی این کارت را انتخاب کنید.";
    if (Number(form.deadline) < 10) wrong.deadline_minutes = "مهلت دست‌کم ۱۰ دقیقه است.";
    const focus = () => setTimeout(() => node.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    setErrors(wrong);
    if (Object.keys(wrong).length) return focus();
    run.mutate(undefined, { onError: (x) => { const f = (x as ApiError).fields ?? {}; setErrors(Object.keys(f).length ? f : { form: x.message }); focus(); } });
  };
  const preview = { id: 0, number: form.number, holder_name: form.holder_name, bank_name: bankName, iban: form.iban ? `IR${form.iban}` : "", style: form.style, color: form.color, instructions: form.instructions, deadline_minutes: Number(form.deadline) || 0 };
  return (
    <>
      <PageHeader title={item ? "ویرایش کارت" : "کارت تازه"} description="هرچه می‌نویسید همان لحظه روی پیش‌نمایش می‌آید. تا ذخیره نکنید مشتری آن را نمی‌بیند." />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_30rem]">
        <form onSubmit={submit} noValidate className="surface grid gap-x-5 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
          <Field label="شماره کارت" required error={error("number")} className="sm:col-span-full">{(p) => <Input {...p} dir="ltr" inputMode="numeric" autoComplete="off" className="text-lg tracking-wider" placeholder="0000 0000 0000 0000" value={groupCard(form.number)} onChange={(e) => set({ number: cardDigits(e.target.value) })} />}</Field>
          <Field label="نام صاحب کارت" required error={error("holder_name")}>{(p) => <Input {...p} autoComplete="off" maxLength={80} value={form.holder_name} onChange={(e) => set({ holder_name: e.target.value })} />}</Field>
          <Field label="بانک" required hint={!bank && found ? "از روی شماره کارت پیدا شد." : undefined} error={error("bank")}>{(p) => <Select {...p} value={code} onChange={(e) => setBank(e.target.value === found ? "" : e.target.value)}><option value="" disabled>بعد از نوشتن شماره پیدا می‌شود</option>{banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</Select>}</Field>
          <Field label="شبا" error={error("iban")} className="sm:col-span-full">{(p) => <span dir="ltr" className="flex items-center gap-2"><span className="text-sm text-muted">IR</span><Input {...p} dir="ltr" inputMode="numeric" autoComplete="off" value={groupIban(form.iban)} onChange={(e) => set({ iban: cleanIban(e.target.value) })} /></span>}</Field>
          <Field label="حساب بانکی شرکت" required error={error("bank_account")} hint="واریزهای این کارت در حسابداری روی این حساب می‌نشیند.">{(p) => <RemoteSelect {...p} source={SOURCES.bankAccount} value={form.bank_account} onChange={(bank_account) => set({ bank_account })} />}</Field>
          <Field label="مهلت پرداخت (دقیقه)" required error={error("deadline_minutes")}>{(p) => <NumberInput {...p} max={10080} value={form.deadline} onChange={(deadline) => set({ deadline })} />}</Field>
          <fieldset className="sm:col-span-full"><legend className="mb-2 text-sm font-medium text-title">رنگ کارت</legend><div className="flex flex-wrap items-center gap-2">{STYLES.map(([value, label]) => <label key={value} className="flex min-h-11 cursor-pointer items-center rounded-xl border border-line px-4 text-sm transition-colors has-checked:border-navy has-checked:bg-navy/6 has-checked:font-bold has-checked:text-title has-focus-visible:outline-2 has-focus-visible:outline-orange"><input type="radio" name="style" className="sr-only" checked={form.style === value} onChange={() => set({ style: value })} />{label}</label>)}{form.style === "custom" && <input type="color" aria-label="رنگ دلخواه کارت" value={form.color} onChange={(e) => set({ color: e.target.value })} className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-card p-1" />}</div></fieldset>
          <Field label="راهنمای پرداخت" className="sm:col-span-full" error={error("instructions")} hint="زیر کارت به مشتری نشان داده می‌شود.">{(p) => <Textarea {...p} maxLength={600} rows={3} value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} />}</Field>
          <Switch checked={form.is_active} onChange={(is_active) => set({ is_active })} label="کارت فعال است" />
          {error("form") && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad sm:col-span-full">{error("form")}</p>}
          <div className="flex gap-2 sm:col-span-full"><Button type="submit" loading={run.isPending}>{item ? "ذخیرهٔ کارت" : "افزودن کارت"}</Button><Button variant="outline" onClick={onClose}>انصراف</Button></div>
        </form>
        <section aria-label="پیش‌نمایش صفحهٔ پرداخت" className="xl:sticky xl:top-20">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-base">آنچه مشتری می‌بیند</h2><div className="flex gap-1" role="group" aria-label="اندازهٔ پیش‌نمایش">{([["desktop", "رایانه", Monitor], ["mobile", "گوشی", Smartphone]] as const).map(([value, label, Icon]) => <Button key={value} size="sm" variant={device === value ? "navy" : "outline"} aria-pressed={device === value} onClick={() => setDevice(value)}><Icon />{label}</Button>)}</div></div>
          <div data-preview className={cn("mx-auto rounded-3xl border border-line bg-page p-5 transition-[max-width] duration-300", device === "mobile" ? "max-w-[20rem]" : "max-w-full sm:p-8")}><CardPanel card={preview} amount="12500000" /></div>
          <p className="mt-2 text-xs text-muted">مبلغ نمونه است؛ مشتری مبلغ سفارش خودش را می‌بیند.</p>
        </section>
      </div>
    </>
  );
}
