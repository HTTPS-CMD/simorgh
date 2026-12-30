"use client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Barcode, ShoppingCart, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useRef, useState } from "react";
import { toast } from "sonner";
import { SPRING } from "@/components/motion/presets";
import { Button } from "@/components/ui/button";
import { Field, Input, NumberInput, Select, Textarea } from "@/components/ui/controls";
import { Card, Empty, ErrorState, Ltr, PageHeader, PageSkeleton } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api, newKey } from "@/lib/api/client";
import type { FinanceSummary, Page, PortalOrder, PortalProduct, Quote } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber, toEn, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useMoney, useSession } from "@/lib/session";
import { CART_KEY, useCart } from "../cart";
import { canBuy, Quantity } from "../catalog/buy";
import { ProductImage } from "../catalog/media";

function Lines({ quote, onQuantity, busy }: { quote: Quote; onQuantity: (product: number, quantity: number) => void; busy?: boolean }) {
  const { money } = useMoney();
  return (
    <ul className={cn("transition-opacity", busy && "opacity-60")}>
      <AnimatePresence initial={false}>
        {quote.lines.map((l) => (
          <motion.li key={l.product} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={SPRING.soft} className="overflow-hidden border-b border-line/70 last:border-0">
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_2.75rem] items-center gap-x-4 gap-y-3 p-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto_9rem_auto] sm:px-5">
              <Link href={`/portal/products/${l.product}`} tabIndex={-1} aria-hidden data-mini><ProductImage src={l.image} category={l.category} className="rounded-xl" /></Link>
              <div className="min-w-0"><Link href={`/portal/products/${l.product}`} className="font-extrabold text-title hover:underline">{l.name}</Link><p className="text-xs text-muted"><Ltr>{l.sku}</Ltr>، {l.brand_name}</p>{l.unit_price && <p className="nums text-xs">هر {l.unit} {money(l.unit_price)}</p>}{l.campaign && <p className="text-xs text-orange-ink">{l.campaign}</p>}{l.problem && <p role="alert" className="text-xs font-medium text-bad">{toFa(l.problem)}</p>}</div>
              <Button variant="ghost" size="icon" className="self-start text-muted hover:text-bad sm:order-last sm:self-center" aria-label={`حذف ${l.name}`} onClick={() => onQuantity(l.product, 0)}><Trash2 /></Button>
              <div className="col-span-3 flex items-center justify-between gap-3 sm:contents"><Quantity label={`تعداد ${l.name}`} value={l.quantity} onChange={(q) => onQuantity(l.product, q)} />
              <span className="nums text-end font-extrabold whitespace-nowrap text-title">{money(l.line_total)}</span></div>
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** Prices, tax and credit are calculated by the server; this only shows them and submits the order. */
function Summary({ quote, submit, disabled }: { quote: Quote; submit: (body: { payment_method: string; note: string; address: string; draft: boolean }, key: string) => Promise<PortalOrder>; disabled?: boolean }) {
  const { money } = useMoney();
  const { can } = useSession();
  const router = useRouter();
  const key = useRef(newKey());
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  const finance = useQuery({ queryKey: ["portal-finance"], queryFn: () => api<FinanceSummary>("portal/finance/"), enabled: can("portal.finance") });
  const hasCredit = Number(finance.data?.credit_limit ?? 0) > 0;
  const short = method === "credit" && finance.data && Number(quote.total) > Number(finance.data.available_credit);
  const place = useAction((draft: boolean) => submit({ payment_method: method, note, address, draft }, key.current), { onDone: (order) => { toast.success(order.status === "draft" ? "پیش‌نویس ذخیره شد." : `سفارش ${toFa(order.number)} ثبت شد.`); router.push(`/portal/orders/${order.id}`); } });
  const rows: [string, string][] = [["جمع کالا", quote.subtotal], ["تخفیف", quote.discount], [`مالیات (${formatNumber(quote.tax_rate)}٪)`, quote.tax], ["هزینهٔ حمل", quote.shipping]];
  return (
    <Card title="ثبت سفارش" className="lg:sticky lg:top-24">
      <dl className="nums grid gap-2 text-sm">{rows.filter(([k, v]) => k === "جمع کالا" || Number(v)).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{money(v)}</dd></div>)}<div className="flex justify-between border-t pt-3 text-base font-bold text-title"><dt>مبلغ نهایی</dt><dd>{money(quote.total)}</dd></div></dl>
      {Number(quote.shipping) === 0 && <p className="mt-1 text-xs text-muted">هزینهٔ حمل را کارشناس فروش هنگام تأیید اضافه می‌کند.</p>}
      <div className="mt-5 grid gap-4">
        {hasCredit && <Field label="روش پرداخت" required error={short ? `اعتبار شما ${money(finance.data!.available_credit)} است و برای این سفارش کافی نیست.` : undefined} hint={`اعتبار باقی‌مانده: ${money(finance.data!.available_credit)}`}>{(p) => <Select {...p} value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">نقدی یا واریز بانکی</option><option value="credit">خرید اعتباری</option></Select>}</Field>}
        <Field label="نشانی تحویل" hint="اگر خالی بماند، نشانی حساب شما ثبت می‌شود.">{(p) => <Input {...p} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
        <Field label="توضیح برای فروش">{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />}</Field>
        <Button size="lg" disabled={disabled || !quote.can_order || Boolean(short)} loading={place.isPending} onClick={() => place.mutate(false)}>ثبت سفارش</Button>
        <Button variant="ghost" size="sm" disabled={disabled || !quote.lines.length || place.isPending} onClick={() => place.mutate(true)}>ذخیره به‌عنوان پیش‌نویس</Button>
        {!quote.can_order && quote.lines.length > 0 && <p className="text-sm text-bad">موردهای قرمز را اصلاح یا حذف کنید.</p>}
      </div>
    </Card>
  );
}

export function CartPage() {
  const client = useQueryClient();
  const { data, error, refetch } = useCart();
  const change = useAction(({ product, quantity }: { product: number; quantity: number }) => api<Quote>("portal/cart/", { method: "PUT", body: { product, quantity } }), { onDone: (q) => client.setQueryData(CART_KEY, q) });
  const clear = useAction(() => api("portal/cart/", { method: "DELETE" }), { success: "سبد خالی شد." });
  if (error) return <ErrorState error={error} retry={refetch} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="سبد خرید">{data.lines.length > 0 && <ConfirmButton variant="outline" title="خالی کردن سبد" description="همهٔ کالاهای سبد حذف می‌شوند." confirmLabel="خالی کردن" danger onConfirm={() => clear.mutateAsync()}>خالی کردن سبد</ConfirmButton>}</PageHeader>
      {data.lines.length === 0 ? <Card className="enter"><Empty title="سبد خرید خالی است" icon={ShoppingCart}>از روی خودرو قطعه را پیدا کنید یا کد آن را بزنید.<span className="mt-4 flex flex-wrap justify-center gap-2"><Button asChild><Link href="/portal/catalog">رفتن به کاتالوگ</Link></Button><Button asChild variant="outline"><Link href="/portal/quick-order">سفارش با کد</Link></Button></span></Empty></Card> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-6"><Card flush><Lines quote={data} busy={change.isPending} onQuantity={(product, quantity) => change.mutate({ product, quantity })} /></Card>
          <Summary quote={data} disabled={change.isPending} submit={(body, key) => api("portal/orders/", { method: "POST", body: { ...body, source: "portal" }, idempotencyKey: key })} /></div>
      )}
    </>
  );
}

type QuickLine = { product: number; quantity: number };
export function QuickOrderPage() {
  const [lines, setLines] = useState<QuickLine[]>([]);
  const [code, setCode] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [problem, setProblem] = useState("");
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const term = useDeferredValue(code.trim());
  const { money } = useMoney();
  const found = useQuery({ queryKey: ["quick-search", term], queryFn: () => api<Page<PortalProduct>>("portal/products/", { params: { search: term, page_size: 6 } }), enabled: term.length >= 2 });
  const quote = useQuery({ queryKey: ["quick-quote", lines], queryFn: () => api<Quote>("portal/quote/", { method: "POST", body: { items: lines } }), enabled: lines.length > 0, placeholderData: keepPreviousData });

  const put = (product: number, amount: number, add = true) => setLines((all) => {
    const old = all.find((l) => l.product === product);
    if (!old) return [{ product, quantity: amount }, ...all];
    const next = add ? old.quantity + amount : amount;
    return next > 0 ? all.map((l) => (l.product === product ? { product, quantity: next } : l)) : all.filter((l) => l.product !== product);
  });
  const done = () => { setCode(""); setQuantity("1"); setProblem(""); input.current?.focus(); };
  const addCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setAdding(true);
    try {
      const result = await api<Quote>("portal/quote/", { method: "POST", body: { items: [{ code: code.trim(), quantity: Number(quantity) || 1 }] } });
      if (result.lines[0]) { put(result.lines[0].product, Number(quantity) || 1); done(); }
      else if (found.data?.results.length === 1) { put(found.data.results[0].id, Number(quantity) || 1); done(); }
      else setProblem("کالایی با این کد پیدا نشد. نام قطعه را بنویسید و از فهرست انتخاب کنید.");
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setAdding(false);
    }
  };
  const empty: Quote = { lines: [], subtotal: "0", discount: "0", tax_rate: "0", tax: "0", shipping: "0", total: "0", can_order: false };
  const current = lines.length ? (quote.data ?? empty) : empty;
  return (
    <>
      <PageHeader title="سفارش سریع" description="کد قطعه یا بارکد را بزنید، تعداد را بنویسید و Enter را بزنید. مکان‌نما برای کد بعدی آماده می‌ماند." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start lg:gap-6">
        <div className="grid gap-4">
          <form onSubmit={addCode} className="surface p-4 sm:p-5">
            <div className="grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_6rem_auto]">
              <span className="relative"><Barcode className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden /><Input ref={input} autoFocus value={code} onChange={(e) => { setCode(toEn(e.target.value)); setProblem(""); }} placeholder="کد، بارکد یا نام قطعه" aria-label="کد، بارکد یا نام قطعه" aria-invalid={problem ? true : undefined} autoComplete="off" enterKeyHint="next" className="h-12 ps-11 text-base" /></span>
              <NumberInput aria-label="تعداد" value={quantity} onChange={setQuantity} className="h-12 text-center text-base" />
              <Button type="submit" size="lg" loading={adding} className="col-span-2 sm:col-span-1">افزودن</Button>
            </div>
            {problem && <p role="alert" className="mt-2 text-sm text-bad">{problem}</p>}
            {term.length >= 2 && found.data && found.data.results.length > 0 && (
              <ul className="mt-3 divide-y border-t">{found.data.results.map((p) => <li key={p.id}><button type="button" onClick={() => { put(p.id, Math.max(Number(quantity) || 1, p.min_order_quantity ?? 1)); done(); }} disabled={!p.price} className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg px-2 py-2 text-start text-sm hover:bg-page disabled:opacity-50"><span><span className="font-medium text-title">{p.name}</span><span className="block text-xs text-muted"><Ltr>{p.sku}</Ltr>، {p.brand_name}، {!canBuy(p, 1) ? "ناموجود" : p.supply === "available" ? "موجود" : `موجود ${formatNumber(p.available_quantity)}`}</span></span><span className="nums shrink-0">{p.price ? money(p.price.unit_price) : "بدون قیمت"}</span></button></li>)}</ul>
            )}
          </form>
          <Card title={`اقلام سفارش${lines.length ? ` (${toFa(lines.length)})` : ""}`} action={lines.length > 0 && <Button variant="ghost" size="sm" onClick={() => setLines([])}>پاک کردن همه</Button>} flush>
            {quote.error ? <ErrorState error={quote.error} retry={quote.refetch} /> : lines.length === 0 ? <Empty title="هنوز کالایی اضافه نشده است" icon={Barcode} /> : <Lines quote={current} busy={quote.isFetching} onQuantity={(p, q) => put(p, q, false)} />}
          </Card>
        </div>
        <Summary key={lines.length ? "filled" : "empty"} quote={current} disabled={quote.isFetching || !lines.length} submit={(body, key) => api("portal/orders/", { method: "POST", body: { ...body, source: "quick", items: lines }, idempotencyKey: key })} />
      </div>
    </>
  );
}
