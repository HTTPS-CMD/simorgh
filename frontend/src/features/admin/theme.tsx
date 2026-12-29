"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, RotateCcw, Search, TriangleAlert, Undo2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Mark, PartArt, Wheel } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { ErrorState, PageHeader, PageSkeleton } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import { showColors } from "@/lib/cache";
import { cn } from "@/lib/cn";
import { cleanHex, cssVars, hardToRead, palette, SHOWN, type Theme, type ThemeKey } from "@/lib/theme";

type Groups = { groups: { key: string; label: string; items: { key: string; label: string; value: string }[] }[] };
const NOTE: Record<string, string> = {
  theme_main: "این‌ها پایهٔ همه‌جا هستند. بقیهٔ بخش‌ها تا وقتی رنگ جدا نگیرند از همین‌ها پیروی می‌کنند.",
  theme_site: "رنگ جدا برای هر بخش سایت.", theme_controls: "در سایت و همهٔ پنل‌ها.", theme_panel: "پنل مدیر و پنل مشتری و همکار.", theme_status: "برچسب‌ها، پیام‌ها و هشدارها.",
};
const short = (key: string) => key.slice(6) as ThemeKey;

export function ThemePage() {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["theme"], queryFn: () => api<Groups>("admin/theme/"), refetchOnWindowFocus: false });
  // Text exactly as typed; it may be half a code for a moment.
  const [draft, setDraft] = useState<Partial<Record<ThemeKey, string>>>({}), [saving, setSaving] = useState(false);
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  const items = data.groups.flatMap((g) => g.items), saved = Object.fromEntries(items.map((s) => [short(s.key), s.value])) as Record<ThemeKey, string>;
  const theme: Theme = {}, wrong: ThemeKey[] = [];
  for (const key of Object.keys(saved) as ThemeKey[]) {
    const code = cleanHex(draft[key] ?? saved[key]);
    if (code === null) wrong.push(key);
    theme[key] = code ?? saved[key];
  }
  const changed = (Object.keys(saved) as ThemeKey[]).filter((k) => theme[k] !== saved[k]), shown = palette(theme), hard = hardToRead(theme);
  const set = (key: ThemeKey, value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fresh = await api<Groups>("admin/theme/", { method: "PATCH", body: Object.fromEntries(changed.map((k) => [`theme.${k}`, theme[k]])) });
      client.setQueryData(["theme"], fresh);
      setDraft({});
      showColors(theme);
      toast.success("رنگ‌ها ذخیره شد و روی سایت و پنل‌هاست.");
    } catch (x) { toast.error((x as Error).message); } finally { setSaving(false); }
  };
  return (
    <>
      <PageHeader title="رنگ‌بندی" description="کد رنگ هر بخش را بنویسید یا از مربع رنگ انتخاب کنید. تا ذخیره نکنید فقط در پیش‌نمایش دیده می‌شود." />
      <form onSubmit={save} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="grid min-w-0 gap-6">
          {data.groups.map((g) => (
            <section key={g.key} aria-labelledby={g.key} className="surface p-5 sm:p-6">
              <h2 id={g.key} className="text-lg">{g.label}</h2><p className="mt-1 text-sm text-muted">{NOTE[g.key]}</p>
              <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {g.items.map((s) => { const key = short(s.key); return <ColorField key={key} label={s.label} text={draft[key] ?? saved[key]} shown={shown[SHOWN[key]]} chosen={Boolean(theme[key])} wrong={wrong.includes(key)} main={(g.key === "theme_main" && key !== "title") || g.key === "theme_status"} onChange={(v) => set(key, v)} />; })}
              </div>
            </section>
          ))}
        </div>
        <div className="grid min-w-0 gap-4 xl:sticky xl:top-20">
          <Preview theme={theme} />
          {hard.length > 0 && <div role="status" className="rounded-2xl border border-wait/30 bg-wait-soft p-4 text-sm text-wait"><p className="flex items-center gap-2 font-bold"><TriangleAlert className="size-4.5 shrink-0" aria-hidden />این رنگ‌ها کنار هم خوب دیده نمی‌شوند</p><ul className="mt-2 list-inside list-disc leading-7">{hard.map((h) => <li key={h}>{h}</li>)}</ul></div>}
          <div className="surface flex flex-wrap items-center gap-2 p-3">
            <Button type="submit" loading={saving} disabled={!changed.length || wrong.length > 0}>ذخیرهٔ رنگ‌ها</Button>
            {Object.keys(draft).length > 0 && <Button variant="ghost" onClick={() => setDraft({})}><Undo2 />کنار گذاشتن</Button>}
            {Object.values(theme).some(Boolean) && <Button variant="ghost" className="ms-auto" onClick={() => setDraft(Object.fromEntries(Object.keys(saved).map((k) => [k, ""])))}><RotateCcw />رنگ‌های اولیه</Button>}
          </div>
        </div>
      </form>
    </>
  );
}

function ColorField({ label, text, shown, chosen, wrong, main, onChange }: { label: string; text: string; shown: string; chosen: boolean; wrong: boolean; main: boolean; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-title">{label}</label>
      <div dir="ltr" className={cn("flex h-11 items-center rounded-xl border bg-field transition-colors focus-within:border-navy focus-within:outline-2 focus-within:outline-orange/60", wrong ? "border-bad" : "border-field-line")}>
        <input type="color" value={shown} onChange={(e) => onChange(e.target.value)} aria-label={`انتخاب ${label}`} className="ms-1.5 size-8 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0.5" />
        <input id={id} value={text} onChange={(e) => onChange(e.target.value)} placeholder={shown} maxLength={9} spellCheck={false} autoComplete="off" aria-invalid={wrong || undefined} aria-describedby={`${id}-note`} className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-field-ink outline-none placeholder:text-muted" />
        {(chosen || text) && <button type="button" onClick={() => onChange("")} aria-label={`برگرداندن ${label}`} title="برگرداندن" className="me-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-page hover:text-title"><RotateCcw className="size-4" aria-hidden /></button>}
      </div>
      <p id={`${id}-note`} className={cn("mt-1 text-xs", wrong ? "text-bad" : "text-muted")}>{wrong ? "کد رنگ شش رقم دارد، مثل ff7c01." : chosen ? "رنگ انتخابی شما" : main ? "رنگ اولیه" : "خودکار، پیرو رنگ‌های اصلی"}</p>
    </div>
  );
}

/** The same classes as the real pages, inside a box that carries the draft colours. */
function Preview({ theme }: { theme: Theme }) {
  return (
    <figure style={{ ...cssVars(theme), color: "var(--color-ink)", background: "var(--color-page)" } as React.CSSProperties} className="overflow-hidden rounded-2xl border shadow-card">
      <figcaption className="sr-only">پیش‌نمایش رنگ‌ها</figcaption>
      <div role="group" aria-label="پیش‌نمایش بخش‌های سایت و پنل" tabIndex={0} className="max-h-[calc(100dvh-16rem)] min-h-80 overflow-y-auto text-xs [scrollbar-width:thin]"><div aria-hidden inert>
        <div className="area-header flex items-center gap-2 px-4 py-3 text-ink"><span className="flex items-center gap-1.5 font-bold text-title"><Mark className="size-6" />سیمرغ</span><span className="ms-2">کاتالوگ</span><span>برندها</span><span className="ms-auto rounded-lg bg-button px-2.5 py-1.5 font-bold text-button-ink">همکاری</span></div>
        <div className="area-blue relative isolate overflow-hidden p-4 pb-7"><Wheel className="absolute -end-10 -top-10 -z-10 size-48 text-white/7" /><p className="text-lg leading-8 font-black">قطعهٔ درست،<span className="block text-glow">برای همان خودرو</span></p><span className="mt-2 inline-block rounded-lg bg-button px-3 py-1.5 font-bold text-button-ink">انتخاب خودرو</span><PartArt kind="disc" className="absolute end-5 top-5 size-20" /></div>
        <div className="relative -mt-3 bg-notice px-4 py-2 font-extrabold whitespace-nowrap text-notice-ink">قیمت بعد از تأیید حساب نمایش داده می‌شود.</div>
        <div className="grid gap-3 p-4">
          <div className="grid grid-cols-3 gap-2 font-bold">{(["area-blue", "area-flame", "area-pale"] as const).map((c) => <div key={c} className={cn("rounded-xl p-2.5", c)}>خرید<span className="block text-glow">اعتباری</span></div>)}</div>
          <div className="rounded-xl bg-card p-3 shadow-card"><p className="text-sm font-bold text-title">لنت ترمز جلو</p><p className="mt-1">سازگار با سه خودرو</p><p className="text-muted">کد قطعه SP-1007</p><div className="mt-2 flex h-9 items-center gap-2 rounded-lg border border-field-line bg-field px-2.5 text-field-ink"><Search className="size-3.5" />جستجوی قطعه</div><div className="mt-2 flex gap-2"><span className="rounded-lg bg-button px-3 py-1.5 font-bold text-button-ink">افزودن به سبد</span><span className="rounded-lg bg-button2 px-3 py-1.5 text-button2-ink">جزئیات</span></div></div>
          <div className="flex flex-wrap gap-1.5">{([["bg-ok-soft text-ok", "تأییدشده", CircleCheck], ["bg-bad-soft text-bad", "ردشده", CircleAlert], ["bg-wait-soft text-wait", "در انتظار", CircleAlert], ["bg-info-soft text-info", "اطلاع", CircleAlert]] as const).map(([c, label, Icon]) => <span key={label} className={cn("flex items-center gap-1 rounded-full px-2 py-0.5", c)}><Icon className="size-3" />{label}</span>)}</div>
        </div>
        <div className="area-story px-4 py-5 text-center text-sm font-black">هر قطعه، <span className="text-glow">سر جای خودش</span></div>
        <div className="flex items-end gap-1.5 bg-card px-4 pt-4"><span className="h-6 w-5 rounded-t bg-chart" /><span className="h-10 w-5 rounded-t bg-chart" /><span className="h-8 w-5 rounded-t bg-chart" /><span className="ms-auto mb-2 size-7 rounded-md bg-map" /><span className="mb-2 size-7 rounded-md bg-map-off" /></div>
        <div className="area-cta px-4 py-5 text-base font-black">همکار ما شوید</div>
        <div className="area-footer px-4 py-4"><span className="font-bold text-white">سیمرغ</span><p className="mt-1">نشانی، تلفن و پیوندها</p></div>
        <div className="area-side grid gap-1 p-3"><span className="rounded-lg bg-white/12 px-3 py-2 font-bold text-white shadow-[inset_-3px_0_0_var(--color-orange)]">داشبورد</span><span className="flex px-3 py-2 text-white/80">سفارشات<span className="ms-auto rounded bg-orange px-1.5 font-bold text-on-orange">۲</span></span></div>
      </div></div>
    </figure>
  );
}
