"use client";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { BankCard, type BankCardData } from "@/components/bank-card";
import { CopyButton } from "@/components/copy";
import { toFa } from "@/lib/format";
import { useMoney } from "@/lib/session";

export type PayCard = BankCardData & { id: number; instructions: string; deadline_minutes: number };

export function lasting(minutes: number) {
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  return [days && `${toFa(days)} روز`, hours && `${toFa(hours)} ساعت`, rest && `${toFa(rest)} دقیقه`].filter(Boolean).join(" و ") || "کمتر از یک دقیقه";
}

function Left({ until, onEnd }: { until: string; onEnd?: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const seconds = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  const over = seconds === 0;
  useEffect(() => { if (over) onEnd?.(); }, [over, onEnd]);
  if (over) return <>مهلت این پرداخت تمام شد.</>;
  return <>{seconds >= 3600 ? lasting(Math.floor(seconds / 60)) : <bdi dir="ltr" className="tabular-nums">{toFa(`${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`)}</bdi>} تا پایان مهلت پرداخت</>;
}

/** What the customer sees to pay by card: the card, the exact amount, the deadline and the instructions. Also the preview in the admin panel. */
export function CardPanel({ card, amount, until, onEnd }: { card: PayCard; amount: string; until?: string | null; onEnd?: () => void }) {
  const { money, unit } = useMoney();
  // People type Rial in every bank app, whatever unit the site shows.
  const rial = amount.split(".")[0];
  return (
    <div className="grid gap-5">
      <BankCard card={card} className="mx-auto" />
      <dl className="grid gap-1 text-center"><dt className="text-sm text-muted">مبلغ دقیق</dt><dd className="nums text-2xl font-extrabold text-title">{money(amount)}</dd>{unit === "toman" && <dd className="nums text-sm text-muted">برابر با {toFa(Number(rial).toLocaleString("en-US").replaceAll(",", "٬"))} ریال</dd>}</dl>
      <div className="grid gap-2 min-[22rem]:grid-cols-2"><CopyButton text={card.number} label="کپی شمارهٔ کارت" className="px-3" /><CopyButton text={rial} label="کپی مبلغ (ریال)" className="px-3" /></div>
      <p className="flex items-center justify-center gap-2 rounded-xl bg-wait-soft px-4 py-2.5 text-sm text-wait"><Clock className="size-4 shrink-0" aria-hidden /><span>{until ? <Left until={until} onEnd={onEnd} /> : <>مهلت پرداخت: {lasting(card.deadline_minutes)}</>}</span></p>
      {card.instructions && <p className="text-sm leading-7 whitespace-pre-line text-ink">{card.instructions}</p>}
    </div>
  );
}
