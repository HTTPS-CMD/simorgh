import { cn } from "@/lib/cn";
import { groupCard, groupIban } from "@/lib/bank";
import { contrast } from "@/lib/theme";
import { Rotor } from "./brand";

export type BankCardData = { number: string; holder_name: string; bank_name: string; iban?: string; style?: string; color?: string };
const GROUND: Record<string, string> = { brand: "bg-navy text-white", accent: "bg-orange text-on-orange", light: "border border-line bg-card text-title" };

/** The company's card. The live preview in the admin panel and the payment page of customers draw this one component. */
export function BankCard({ card, className }: { card: BankCardData; className?: string }) {
  const custom = card.style === "custom" && /^#[0-9a-f]{6}$/i.test(card.color ?? "") ? card.color! : null;
  const number = card.number.padEnd(16, "•");
  return (
    <div className={cn("@container w-full max-w-[25rem]", className)}>
      <div className={cn("relative isolate flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-2xl p-[6cqw] transition-colors duration-200", custom ? "" : GROUND[card.style ?? "brand"] ?? GROUND.brand)}
        style={custom ? { backgroundColor: custom, color: contrast("#ffffff", custom) >= 4.5 ? "#ffffff" : "#111111" } : undefined}>
        <Rotor className="absolute -end-[14cqw] -bottom-[20cqw] -z-10 size-[66cqw] opacity-[0.09]" />
        <div className="flex items-start justify-between gap-3">
          <span className="text-[5cqw] leading-tight font-extrabold">{card.bank_name || "نام بانک"}</span>
          <svg viewBox="0 0 40 30" className="h-[8cqw] shrink-0" aria-hidden><rect x="1" y="1" width="38" height="28" rx="5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.7" /><path d="M1 11h12v8H1M39 11H27v8h12M13 1v28M27 1v28" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.7" /></svg>
        </div>
        <bdi dir="ltr" className="block text-center text-[6.9cqw] font-bold tracking-[0.04em] whitespace-nowrap tabular-nums">{groupCard(number)}</bdi>
        <div className="grid gap-[1cqw]">
          <span className="truncate text-[4.3cqw] leading-snug font-medium">{card.holder_name || "نام صاحب کارت"}</span>
          {card.iban && <bdi dir="ltr" className="block text-end text-[3.35cqw] whitespace-nowrap tabular-nums opacity-85">{groupIban(card.iban)}</bdi>}
        </div>
      </div>
    </div>
  );
}
