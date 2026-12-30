"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CircleCheck, CircleX, Clock3, CreditCard, Landmark, type LucideIcon, Undo2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { CopyButton } from "@/components/copy";
import { SPRING } from "@/components/motion/presets";
import { Button } from "@/components/ui/button";
import { DateInput, Field, FileInput, Input } from "@/components/ui/controls";
import { Details, ErrorState, Ltr, PageSkeleton } from "@/components/ui/display";
import { api, type ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { formatDateTime, toEn, toFa } from "@/lib/format";
import { todayIso } from "@/lib/jalali";
import { useMoney, useSettings } from "@/lib/session";
import { CardPanel, type PayCard } from "./card-panel";

type Status = "pending" | "awaiting_review" | "paid" | "failed" | "canceled" | "rejected" | "expired";
type Transaction = {
  id: string; number: string; order: number; order_number: string; method: string; method_display: string; amount: string; status: Status; status_display: string; tracking_code: string; masked_card: string;
  message: string; reference: string; created_at: string; expires_at: string | null; paid_at: string | null; card: PayCard | null; receipt_url: string | null; can_retry: boolean;
};
type Method = { code: string; title: string; description: string; cards: PayCard[] };
type PayInfo = {
  order: { id: number; number: string; total: string; paid: string; item_count: number }; amount: string; blocked: { code: string; message: string } | null; open: Transaction | null; methods: Method[];
};
const ICON: Record<string, LucideIcon> = { paystar: Landmark, card_to_card: CreditCard };

const Title = ({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) => <header className="mb-6"><h1 className="text-2xl sm:text-3xl">{children}</h1>{note && <p className="mt-1.5 text-muted">{note}</p>}</header>;

function OrderSummary({ info }: { info: PayInfo }) {
  const { money } = useMoney();
  return (
    <aside aria-label="خلاصهٔ سفارش" className="border-t border-line pt-6 lg:border-s lg:border-t-0 lg:ps-10 lg:pt-1">
      <h2 className="text-base">سفارش <Ltr>{toFa(info.order.number)}</Ltr></h2>
      <dl className="nums mt-4 grid gap-2.5 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-muted">تعداد قلم</dt><dd>{toFa(info.order.item_count)}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">مبلغ سفارش</dt><dd>{money(info.order.total)}</dd></div>
        {Number(info.order.paid) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted">پرداخت‌شده</dt><dd>{money(info.order.paid)}</dd></div>}
        <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-4"><dt className="font-bold text-title">قابل پرداخت</dt><dd className="text-xl font-extrabold text-title">{money(info.amount)}</dd></div>
      </dl>
    </aside>
  );
}

function Choose({ info, onStarted }: { info: PayInfo; onStarted: (t: Transaction) => void }) {
  const [code, setCode] = useState(info.methods[0].code);
  const method = info.methods.find((m) => m.code === code) ?? info.methods[0];
  const [card, setCard] = useState<number | null>(null);
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState("");
  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setFailure("");
    try {
      const result = await api<{ transaction: Transaction; redirect_url: string | null }>(`portal/pay/${info.order.id}/start/`, { method: "POST", body: { method: method.code, ...(method.cards.length ? { card: card ?? method.cards[0].id } : {}) } });
      // The button stays busy until the bank page takes over.
      if (result.redirect_url) return window.location.assign(result.redirect_url);
      onStarted(result.transaction);
    } catch (x) { setFailure((x as Error).message); }
    setBusy(false);
  };
  const choice = "flex w-full cursor-pointer items-center gap-4 rounded-2xl border bg-card p-4 transition-colors has-checked:border-navy has-checked:bg-navy/4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-orange sm:p-5";
  return (
    <form onSubmit={start}>
      <fieldset className="grid gap-3" disabled={busy}>
        <legend className="mb-3 font-bold text-title">روش پرداخت</legend>
        {info.methods.map((m) => { const Icon = ICON[m.code] ?? CreditCard; return (
          <label key={m.code} className={cn(choice, "border-line hover:border-navy/40")}>
            <input type="radio" name="method" value={m.code} checked={method.code === m.code} onChange={() => setCode(m.code)} className="size-5 shrink-0 accent-navy" />
            <span className="min-w-0 flex-1"><span className="block font-bold text-title">{m.title}</span>{m.description && <span className="block text-sm text-muted">{m.description}</span>}</span>
            <Icon className="size-6 shrink-0 text-navy" strokeWidth={1.6} aria-hidden />
          </label>); })}
      </fieldset>
      {method.cards.length > 1 && (
        <fieldset className="mt-6 grid gap-2" disabled={busy}><legend className="mb-2 text-sm font-medium text-title">به کدام کارت واریز می‌کنید؟</legend>
          {method.cards.map((c, i) => <label key={c.id} className={cn(choice, "border-line py-3 text-sm sm:py-3")}><input type="radio" name="card" checked={card === null ? i === 0 : card === c.id} onChange={() => setCard(c.id)} className="size-5 shrink-0 accent-navy" /><span className="flex flex-1 flex-wrap justify-between gap-x-4"><span className="font-medium text-title">{c.bank_name}</span><Ltr className="text-muted">•••• {c.number.slice(-4)}</Ltr></span></label>)}
        </fieldset>
      )}
      {failure && <p role="alert" className="mt-5 rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{failure}</p>}
      <Button type="submit" size="lg" loading={busy} className="mt-6 w-full">{method.code === "card_to_card" ? "دیدن کارت و پرداخت" : "رفتن به درگاه بانک"}</Button>
      <p className="mt-3 text-sm text-muted">{method.code === "card_to_card" ? "بعد از واریز، رسید یا شمارهٔ پیگیری را در همین صفحه می‌فرستید." : "به صفحهٔ بانک می‌روید و بعد از پرداخت به همین سایت برمی‌گردید."}</p>
    </form>
  );
}

const LIMIT = 10 * 1024 * 1024;
function ReceiptForm({ item, onSent }: { item: Transaction; onSent: () => void }) {
  const [receipt, setReceipt] = useState<File | null>(null);
  const [tracking, setTracking] = useState(""), [last4, setLast4] = useState("");
  const [date, setDate] = useState(todayIso()), [time, setTime] = useState(() => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" }).format(new Date()));
  const [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, wrong: Record<string, string> = {};
    if (!receipt && !tracking.trim()) wrong.tracking_number = "تصویر رسید را انتخاب کنید یا شمارهٔ پیگیری را بنویسید.";
    if (last4 && last4.length !== 4) wrong.payer_last4 = "چهار رقم آخر کارت را کامل بنویسید.";
    if (receipt && receipt.size > LIMIT) wrong.receipt = "حجم فایل بیشتر از ۱۰ مگابایت است.";
    setErrors(wrong);
    if (!Object.keys(wrong).length) {
      setBusy(true);
      const body = new FormData();
      if (receipt) body.append("receipt", receipt);
      body.append("tracking_number", tracking.trim()); body.append("payer_last4", last4);
      if (date && time) body.append("paid_at", `${date}T${time}:00+03:30`);
      try { await api(`portal/pay/transactions/${item.id}/receipt/`, { method: "POST", body }); return onSent(); }
      catch (x) { const f = (x as ApiError).fields ?? {}, own = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v)])); setErrors(Object.keys(own).some((k) => ["receipt", "tracking_number", "payer_last4", "paid_at"].includes(k)) ? own : { form: (x as Error).message }); setBusy(false); }
    }
    setTimeout(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  };
  return (
    <form onSubmit={send} noValidate>
      <h2 className="text-lg">رسید واریز</h2><p className="mt-1 mb-5 text-sm text-muted">بعد از واریز، تصویر رسید یا شمارهٔ پیگیری را بفرستید. یکی از این دو کافی است.</p>
      <div className="grid gap-4">
        <Field label="تصویر رسید" error={errors.receipt} hint="JPG، PNG، WebP یا PDF">{(p) => <FileInput {...p} value={receipt} onChange={setReceipt} accept="image/jpeg,image/png,image/webp,application/pdf" />}</Field>
        <Field label="شمارهٔ پیگیری" error={errors.tracking_number}>{(p) => <Input {...p} dir="ltr" inputMode="numeric" autoComplete="off" maxLength={60} value={tracking} onChange={(e) => setTracking(toEn(e.target.value))} />}</Field>
        <Field label="چهار رقم آخر کارت شما" error={errors.payer_last4}>{(p) => <Input {...p} dir="ltr" inputMode="numeric" autoComplete="off" maxLength={4} className="w-28 text-center tracking-[0.3em]" value={last4} onChange={(e) => setLast4(toEn(e.target.value).replace(/\D/g, ""))} />}</Field>
        <div className="grid grid-cols-[1fr_9rem] gap-3"><Field label="تاریخ واریز" required error={errors.paid_at}>{(p) => <DateInput {...p} value={date} onChange={setDate} clearable={false} />}</Field><Field label="ساعت" required>{(p) => <Input {...p} type="time" dir="ltr" value={time} onChange={(e) => setTime(e.target.value)} />}</Field></div>
      </div>
      {errors.form && <p role="alert" className="mt-4 rounded-xl bg-bad-soft px-4 py-3 text-sm text-bad">{errors.form}</p>}
      <Button type="submit" size="lg" loading={busy} className="mt-6 w-full">فرستادن رسید</Button>
    </form>
  );
}

export function PayPage() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), client = useQueryClient();
  const key = ["pay", id];
  const { data: info, error, refetch } = useQuery({ queryKey: key, queryFn: () => api<PayInfo>(`portal/pay/${id}/`), refetchOnWindowFocus: false });
  const [other, setOther] = useState(false);
  const ended = useCallback(() => { setOther(true); void refetch(); }, [refetch]);
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!info) return <PageSkeleton />;
  const open = info.open, back = `/portal/orders/${info.order.id}`;
  if (info.blocked) return (
    <div className="mx-auto max-w-md py-8 text-center"><Clock3 className="mx-auto size-10 text-navy" strokeWidth={1.4} aria-hidden /><h1 className="mt-4 text-2xl">{info.blocked.code === "already_paid" ? "پرداخت این سفارش کامل است" : info.blocked.code === "payment_in_review" ? "پرداخت شما در حال بررسی است" : "هنوز زمان پرداخت این سفارش نرسیده است"}</h1><p className="mt-2 text-muted">{info.blocked.message}</p>
      <Button asChild className="mt-6"><Link href={open ? `/portal/pay/result/${open.id}` : back}>{open ? "دیدن وضعیت پرداخت" : "رفتن به سفارش"}</Link></Button></div>);
  const card = !other && open?.status === "pending" && open.method === "card_to_card" && open.card ? open : null;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={card ? "card" : "choose"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING.soft}>
        {card ? <>
          <Title note={<>سفارش <Ltr>{toFa(info.order.number)}</Ltr></>}>کارت به کارت</Title>
          <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-14">
            <div><CardPanel card={card.card!} amount={card.amount} until={card.expires_at} onEnd={ended} /><Button variant="ghost" className="mt-4 w-full" onClick={() => setOther(true)}><Undo2 />انتخاب روش دیگر</Button></div>
            <div className="border-t border-line pt-8 lg:border-t-0 lg:pt-0"><ReceiptForm item={card} onSent={() => { void client.invalidateQueries(); router.push(`/portal/pay/result/${card.id}`); }} /></div>
          </div>
        </> : <>
          <Title>پرداخت سفارش</Title>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
            {info.methods.length ? <Choose info={info} onStarted={() => { setOther(false); void refetch(); }} /> : (
              <div role="status" className="rounded-2xl bg-wait-soft p-6"><h2 className="text-lg text-wait">الان پرداخت آنلاین ممکن نیست</h2><p className="mt-2">هیچ روش پرداختی برای این مبلغ فعال نیست. سفارش شما محفوظ است؛ برای پرداخت با فروش هماهنگ کنید.</p><Button asChild variant="outline" className="mt-4"><Link href="/contact">تماس با شرکت</Link></Button></div>)}
            <OrderSummary info={info} />
          </div>
        </>}
      </motion.div>
    </AnimatePresence>
  );
}

const LOOK: Record<Status, { icon: LucideIcon; tone: string; title: string; text: string }> = {
  paid: { icon: CircleCheck, tone: "text-ok", title: "پرداخت انجام شد", text: "مبلغ در حساب سفارش شما ثبت شد و سفارش وارد آماده‌سازی می‌شود." },
  awaiting_review: { icon: Clock3, tone: "text-wait", title: "رسید شما رسید", text: "واحد مالی واریز را با حساب بانکی مطابقت می‌دهد. نتیجه را با اعلان به شما خبر می‌دهیم." },
  pending: { icon: Clock3, tone: "text-wait", title: "در انتظار پاسخ بانک", text: "نتیجهٔ پرداخت هنوز روشن نشده است و خودمان آن را پیگیری می‌کنیم. تا روشن شدن نتیجه دوباره پرداخت نکنید." },
  failed: { icon: CircleX, tone: "text-bad", title: "پرداخت انجام نشد", text: "" },
  canceled: { icon: CircleX, tone: "text-muted", title: "پرداخت لغو شد", text: "سفارش شما سر جایش است و هر وقت بخواهید می‌توانید دوباره پرداخت کنید." },
  rejected: { icon: CircleX, tone: "text-bad", title: "رسید تأیید نشد", text: "" },
  expired: { icon: Clock3, tone: "text-muted", title: "مهلت پرداخت تمام شد", text: "سفارش شما سر جایش است. برای پرداخت دوباره شروع کنید." },
};
export function PayResult() {
  const { id } = useParams<{ id: string }>(), client = useQueryClient();
  const { money } = useMoney(), phone = useSettings()?.["company.phone"];
  const [checking, setChecking] = useState(false);
  const { data: t, error, refetch } = useQuery({ queryKey: ["pay-result", id], queryFn: () => api<Transaction>(`portal/pay/transactions/${id}/`), refetchInterval: (q) => (q.state.data?.status === "pending" ? 6000 : q.state.data?.status === "awaiting_review" ? 30_000 : false) });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!t) return <PageSkeleton />;
  const look = LOOK[t.status], Icon = look.icon;
  const check = async () => { setChecking(true); try { client.setQueryData(["pay-result", id], await api<Transaction>(`portal/pay/transactions/${id}/check/`, { method: "POST" })); } catch { /* the page keeps asking by itself */ } setChecking(false); };
  const details: [string, React.ReactNode][] = [["مبلغ", money(t.amount)], ["روش", t.method_display], ["کد پیگیری", t.tracking_code && <Ltr>{t.tracking_code}</Ltr>], ["شمارهٔ پرداخت", <Ltr key="n">{t.number}</Ltr>], ["کارت پرداخت‌کننده", t.masked_card && <Ltr>{t.masked_card}</Ltr>], ["زمان", formatDateTime(t.paid_at ?? t.created_at)]];
  return (
    <div className="mx-auto max-w-lg">
      <AnimatePresence mode="wait" initial>
        <motion.div key={t.status} role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING.soft} className="text-center">
          <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={SPRING.soft} className="inline-block"><Icon className={cn("size-16", look.tone)} strokeWidth={1.4} aria-hidden /></motion.span>
          <h1 className="mt-4 text-2xl sm:text-3xl">{look.title}</h1>
          <p className="mx-auto mt-2 max-w-md">{t.status === "rejected" && t.message ? `دلیل: ${t.message}` : ["failed", "canceled"].includes(t.status) && t.message ? t.message : look.text}</p>
        </motion.div>
      </AnimatePresence>
      <div className="surface mt-8 p-5 sm:p-6"><p className="mb-4 border-b border-line pb-4 font-bold text-title">سفارش <Ltr>{toFa(t.order_number)}</Ltr></p><Details className="grid-cols-2" items={details.filter(([, v]) => v)} />{t.receipt_url && <a href={t.receipt_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center text-sm text-title underline underline-offset-4">دیدن رسیدی که فرستادید</a>}</div>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        {t.can_retry && <Button asChild size="lg"><Link href={`/portal/pay/${t.order}`}>پرداخت دوباره</Link></Button>}
        {t.status === "pending" && t.method === "paystar" && <Button size="lg" loading={checking} onClick={check}>بررسی دوباره</Button>}
        {t.status === "pending" && t.method === "card_to_card" && <Button asChild size="lg"><Link href={`/portal/pay/${t.order}`}>فرستادن رسید</Link></Button>}
        <Button asChild size="lg" variant={["paid", "awaiting_review"].includes(t.status) ? "primary" : "outline"}><Link href={`/portal/orders/${t.order}`}>رفتن به سفارش</Link></Button>
        {t.tracking_code && <CopyButton text={t.tracking_code} label="کپی کد پیگیری" className="h-12" />}
      </div>
      {t.status === "failed" && phone && <p className="mt-6 text-center text-sm text-muted">اگر مبلغی کم شد و برنگشت، با شمارهٔ <a href={`tel:${phone}`} className="text-title underline"><Ltr>{phone}</Ltr></a> تماس بگیرید و شمارهٔ پرداخت را بگویید.</p>}
    </div>
  );
}
export const BackToOrders = () => <Link href="/portal/orders" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-muted hover:text-title"><ArrowRight className="size-4" aria-hidden />سفارش‌ها</Link>;
