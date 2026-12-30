"use client";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, ChevronLeft, ChevronRight, ChevronsUpDown, Eye, EyeOff, Paperclip, X } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { api, type Params } from "@/lib/api/client";
import type { Page } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, group, moneyDigits, toEn, toFa } from "@/lib/format";
import { fromIso, isLeap, type JDate, monthLength, MONTHS, todayIso, toIso, weekday } from "@/lib/jalali";
import { useMoney } from "@/lib/session";
import { Button } from "./button";
import { Popover } from "./overlay";

const box = "w-full rounded-xl border border-field-line bg-field text-sm text-field-ink transition-colors placeholder:text-muted hover:border-navy/50 focus:border-navy focus:outline-2 focus:outline-offset-0 focus:outline-orange/60 disabled:bg-page disabled:text-muted aria-invalid:border-bad";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(box, "h-11 px-3", className)} {...props} />;
}
export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(box, "min-h-20 px-3 py-2.5 leading-7", className)} {...props} />;
}
export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select className={cn(box, "h-11 appearance-none ps-3 pe-9", className)} {...props}>{children}</select>
      <ChevronsUpDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </span>
  );
}
export function Checkbox({ label, className, ...props }: React.ComponentProps<"input"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex min-h-9 items-center gap-2.5 text-sm", className)}>
      <input type="checkbox" className="size-4.5 shrink-0 accent-navy" {...props} />
      <span>{label}</span>
    </label>
  );
}
/** An on/off control that takes effect at once or with the form it sits in. */
export function Switch({ checked, onChange, label, disabled, hideLabel }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean; hideLabel?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={hideLabel ? label : undefined} disabled={disabled} onClick={() => onChange(!checked)} className="group inline-flex min-h-11 items-center gap-3 text-sm font-medium text-title disabled:opacity-60">
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-ok" : "bg-steel-deep")}><span className={cn("absolute start-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-200", checked && "-translate-x-5")} style={{ backgroundColor: "#fff" }} aria-hidden /></span>
      {!hideLabel && label}
    </button>
  );
}
export function PasswordInput(props: React.ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <Input {...props} type={shown ? "text" : "password"} dir="ltr" className="pe-3 ps-11 text-start" />
      <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "پنهان کردن رمز" : "نمایش رمز"} className="absolute inset-y-0 left-0 grid w-11 place-items-center text-muted hover:text-title">
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </span>
  );
}

export function Field({ label, aside, error, hint, required, children, className }: {
  label: string; aside?: React.ReactNode; error?: string; hint?: React.ReactNode; required?: boolean; className?: string; children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3"><label htmlFor={id} className="block text-sm font-medium text-title">{label}{!required && <span className="font-normal text-muted"> (اختیاری)</span>}</label>{aside}</div>
      {children({ id, ...(error ? { "aria-invalid": true as const } : {}), ...(note ? { "aria-describedby": `${id}-note` } : {}) })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-xs", error ? "text-bad" : "text-muted")}>{note}</p>}
    </div>
  );
}

/** A six-digit code: one real field under six boxes, so pasting, filling from the message and deleting work as in any field. The next field gets the focus when it is complete. */
export function OtpInput({ value, onChange, ...props }: { value: string; onChange: (v: string) => void; id?: string; "aria-invalid"?: true; "aria-describedby"?: string }) {
  return (
    <span dir="ltr" className="group relative block">
      <input {...props} autoFocus value={value} inputMode="numeric" autoComplete="one-time-code" className="absolute inset-0 z-10 w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
        onChange={(e) => {
          const code = toEn(e.target.value).replace(/\D/g, "").slice(0, 6), form = e.target.form, self = e.target;
          onChange(code);
          if (code.length === 6 && value.length < 6 && form) { const all = [...form.querySelectorAll<HTMLInputElement>("input")]; all[all.indexOf(self) + 1]?.focus(); }
        }} />
      <span className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => <span key={i} className={cn("grid h-14 place-items-center rounded-lg border bg-field text-xl font-bold text-field-ink transition-colors duration-150", props["aria-invalid"] ? "border-bad" : value[i] ? "border-navy" : "border-field-line", i === Math.min(value.length, 5) && "group-focus-within:border-navy group-focus-within:shadow-[0_0_0_2px_var(--color-orange)]")}>{value[i] && <span className="animate-in">{toFa(value[i])}</span>}</span>)}
      </span>
    </span>
  );
}

type Basic = { id?: string; disabled?: boolean; "aria-invalid"?: true; "aria-describedby"?: string; className?: string };

/** Whole numbers, typed with Persian or Latin digits. */
export function NumberInput({ value, onChange, grouped, max, ...props }: Basic & { value: string; onChange: (value: string) => void; grouped?: boolean; max?: number; placeholder?: string; "aria-label"?: string }) {
  return (
    <Input {...props} inputMode="numeric" autoComplete="off" value={value ? toFa(grouped ? group(value) : value) : ""}
      onChange={(e) => {
        const digits = toEn(e.target.value).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 18);
        onChange(max !== undefined && Number(digits) > max ? String(max) : digits);
      }} />
  );
}

/** The value is Rial (as the API expects); the person types in the unit chosen in settings. */
export function MoneyInput({ value, onChange, ...props }: Basic & { value: string; onChange: (rial: string) => void; placeholder?: string; "aria-label"?: string }) {
  const { unit, unitLabel } = useMoney();
  const parts = moneyDigits(value, unit);
  const shown = !value || !parts ? "" : parts.whole;
  return (
    <span className="relative block">
      <NumberInput {...props} className={cn("pe-16", props.className)} grouped value={shown} onChange={(digits) => onChange(digits && unit === "toman" ? `${digits}0` : digits)} />
      <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-muted">{unitLabel}</span>
    </span>
  );
}

const DAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
export function DateInput({ value, onChange, placeholder = "انتخاب تاریخ", clearable = true, ...props }: Basic & { value: string; onChange: (iso: string) => void; placeholder?: string; clearable?: boolean; "aria-label"?: string }) {
  const [open, setOpen] = useState(false);
  const today = fromIso(todayIso());
  const selected = value ? fromIso(value) : null;
  const [view, setView] = useState<JDate>(selected ?? today);
  const move = (by: number) => setView((v) => {
    const index = v.y * 12 + v.m - 1 + by;
    return { y: Math.floor(index / 12), m: (index % 12) + 1, d: 1 };
  });
  const same = (a: JDate | null, d: number) => a?.y === view.y && a.m === view.m && a.d === d;
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setView(selected ?? today); }} className="w-76 p-3" align="start"
      trigger={
        <button type="button" {...props} className={cn(box, "flex h-11 items-center justify-between gap-2 px-3 text-start", props.className)}>
          <span className={value ? "" : "text-muted"}>{value ? formatDate(value) : placeholder}</span>
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      }>
      <div className="mb-2 flex items-center justify-between gap-1">
        <Button variant="ghost" size="iconSm" onClick={() => move(-1)} aria-label="ماه قبل"><ChevronRight /></Button>
        <div className="flex gap-1 text-sm font-medium text-title">
          <select aria-label="ماه" className="rounded-md px-1 py-1" value={view.m} onChange={(e) => setView({ ...view, m: Number(e.target.value) })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          <select aria-label="سال" className="rounded-md px-1 py-1" value={view.y} onChange={(e) => setView({ ...view, y: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => today.y - 10 + i).concat(Math.abs(view.y - today.y) > 10 ? [view.y] : []).map((y) => <option key={y} value={y}>{toFa(y)}</option>)}
          </select>
        </div>
        <Button variant="ghost" size="iconSm" onClick={() => move(1)} aria-label="ماه بعد"><ChevronLeft /></Button>
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {DAYS.map((d) => <span key={d} className="py-1 text-xs text-muted">{d}</span>)}
        {Array.from({ length: weekday({ ...view, d: 1 }) }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: monthLength(view.y, view.m) }, (_, i) => i + 1).map((d) => (
          <button key={d} type="button" onClick={() => { onChange(toIso({ ...view, d })); setOpen(false); }} aria-label={`${toFa(d)} ${MONTHS[view.m - 1]} ${toFa(view.y)}`} aria-pressed={same(selected, d)}
            className={cn("mx-auto size-9 rounded-lg hover:bg-page", same(today, d) && "font-bold text-orange-ink", same(selected, d) && "bg-navy text-white hover:bg-navy")}>{toFa(d)}</button>
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t pt-2 text-sm">
        <Button variant="ghost" size="sm" onClick={() => { onChange(todayIso()); setOpen(false); }}>امروز</Button>
        {clearable && value && <Button variant="ghost" size="sm" onClick={() => { onChange(""); setOpen(false); }}>پاک کردن</Button>}
        {isLeap(view.y) && view.m === 12 && <span className="self-center text-xs text-muted">سال کبیسه</span>}
      </div>
    </Popover>
  );
}

export type Option = { value: string; label: string; note?: string };
export type RemoteSource = { path: string; params?: Params; label: (row: Record<string, unknown>) => string; note?: (row: Record<string, unknown>) => string; valueKey?: string };

function useOptions(source: RemoteSource, search: string, enabled: boolean) {
  return useQuery({
    queryKey: ["options", source.path, source.params, search], enabled,
    queryFn: () => api<Page<Record<string, unknown>>>(source.path, { params: { ...source.params, search, page_size: 30 } }).then((page) =>
      page.results.map((row): Option => ({ value: String(row[source.valueKey ?? "id"]), label: source.label(row), note: source.note?.(row) }))),
  });
}

/** Searchable select backed by a list endpoint. */
export function RemoteSelect({ source, value, onChange, initialLabel, placeholder = "جستجو و انتخاب", clearable, onOption, ...props }: Basic & {
  source: RemoteSource; value: string; onChange: (value: string) => void; initialLabel?: string; placeholder?: string; clearable?: boolean; onOption?: (option: Option) => void; "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Option | null>(null);
  const term = useDeferredValue(search);
  const { data, isFetching, error } = useOptions(source, term, open || Boolean(value && !initialLabel && !picked));
  const label = picked?.value === value ? picked.label : (data?.find((o) => o.value === value)?.label ?? initialLabel ?? (value ? `شناسه ${toFa(value)}` : ""));
  const choose = (option: Option) => { setPicked(option); onChange(option.value); onOption?.(option); setOpen(false); setSearch(""); };
  return (
    <Popover open={open} onOpenChange={setOpen} align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-2"
      trigger={
        <button type="button" {...props} aria-haspopup="listbox" className={cn(box, "flex h-11 items-center justify-between gap-2 px-3 text-start", props.className)}>
          <span className={cn("truncate", !value && "text-muted")}>{value ? label : placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      }>
      <Input autoFocus value={search} onChange={(e) => setSearch(toEn(e.target.value))} placeholder="بنویسید تا پیدا شود" aria-label="جستجو" className="mb-2 h-10"
        onKeyDown={(e) => { if (e.key === "Enter" && data?.[0]) { e.preventDefault(); choose(data[0]); } }} />
      <div className="max-h-64 overflow-y-auto" role="listbox">
        {clearable && value && <button type="button" className="w-full rounded-lg px-3 py-2 text-start text-sm text-muted hover:bg-page" onClick={() => { onChange(""); setPicked(null); setOpen(false); }}>بدون انتخاب</button>}
        {data?.map((o) => (
          <button key={o.value} type="button" role="option" aria-selected={o.value === value} onClick={() => choose(o)} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-sm hover:bg-page">
            <span>{o.label}{o.note && <span className="block text-xs text-muted">{o.note}</span>}</span>
            {o.value === value && <Check className="size-4 text-orange-ink" aria-hidden />}
          </button>
        ))}
        {error ? <p className="px-3 py-4 text-sm text-bad">{error.message}</p> : isFetching && !data ? <p className="px-3 py-4 text-sm text-muted">در حال جستجو…</p> : data?.length === 0 && <p className="px-3 py-4 text-sm text-muted">موردی پیدا نشد.</p>}
      </div>
    </Popover>
  );
}

export function RemoteMultiSelect({ source, value, onChange, labels = {}, ...props }: Basic & { source: RemoteSource; value: string[]; onChange: (value: string[]) => void; labels?: Record<string, string> }) {
  const [known, setKnown] = useState(labels);
  return (
    <div>
      <RemoteSelect {...props} source={source} value="" onChange={(id) => id && !value.includes(id) && onChange([...value, id])} onOption={(o) => setKnown((k) => ({ ...k, [o.value]: o.label }))} />
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {value.map((id) => (
            <li key={id} className="flex items-center gap-1 rounded-md bg-navy/7 py-1 ps-2.5 pe-1 text-xs text-title">
              {known[id] ?? labels[id] ?? toFa(id)}
              <button type="button" className="grid size-6 place-items-center rounded hover:bg-navy/10" aria-label={`حذف ${known[id] ?? labels[id] ?? id}`} onClick={() => onChange(value.filter((v) => v !== id))}><X className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FileInput({ value, onChange, accept = "image/jpeg,image/png,image/webp,application/pdf", ...props }: Basic & { value: File | null; onChange: (file: File | null) => void; accept?: string }) {
  return (
    <div className={cn(box, "flex min-h-11 items-center gap-2 px-3 focus-within:outline-2 focus-within:outline-orange/60")}>
      <Paperclip className="size-4 shrink-0 text-muted" aria-hidden />
      <label className="min-w-0 flex-1 cursor-pointer truncate py-2.5">
        <span className={value ? "" : "text-muted"}>{value ? value.name : accept.includes("pdf") ? "انتخاب تصویر یا PDF" : accept.includes("image") ? "انتخاب تصویر" : "انتخاب فایل اکسل"}</span>
        <input {...props} type="file" accept={accept} className="sr-only" onChange={(e) => { onChange(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      </label>
      {value && <button type="button" onClick={() => onChange(null)} aria-label="حذف فایل" className="text-muted hover:text-bad"><X className="size-4" /></button>}
    </div>
  );
}
