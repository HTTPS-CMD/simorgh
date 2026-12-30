"use client";
import { Download, Globe, House, PackageSearch, ReceiptText, Search, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { Mark, PartArt, Wheel } from "@/components/brand";
import { InstallGuide } from "@/components/install";
import { Button } from "@/components/ui/button";
import { offerInstall } from "@/lib/install";
import { Reveal } from "./parts";

const float = (seconds: number, delay = 0) => ({ animationDuration: `${seconds}s`, animationDelay: `${-delay}s` });
const FLOAT = "moves absolute animate-float drop-shadow-[0_14px_14px_color-mix(in_srgb,var(--color-navy-deep)_28%,transparent)]";

/** A parcel, a map pin and a leaf in the same soft light as the phone. */
function Scenery() {
  const id = useId();
  const tone = (name: string, from: string, to: string) => <linearGradient id={`${id}${name}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={`var(--color-${from})`} /><stop offset="1" stopColor={`var(--color-${to})`} /></linearGradient>;
  return (
    <svg viewBox="0 0 600 520" className="absolute inset-0 size-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id={`${id}ground`} cx="0.35" cy="0.25" r="0.95"><stop stopColor="var(--color-navy-soft)" /><stop offset="0.6" stopColor="var(--color-navy)" /><stop offset="1" stopColor="var(--color-navy-deep)" /></radialGradient>
        {tone("leaf", "orange-light", "orange-deep")}{tone("leaf2", "orange", "orange-deep")}
      </defs>
      <path d="M92 300C84 190 176 108 300 118C420 128 540 178 540 304C540 420 420 484 292 474C176 466 100 412 92 300Z" fill={`url(#${id}ground)`} />
      <path d="M150 214C188 160 262 142 322 150" fill="none" stroke="var(--color-white)" strokeOpacity="0.22" strokeWidth="14" strokeLinecap="round" />
      {/* Feathers of the house sign, growing at both sides. */}
      <g transform="translate(505 452)">{[-62, -36, -10, 16].map((a, i) => <path key={a} d="M0 0C34-34 38-94 8-150C-30-104-34-40 0 0Z" transform={`rotate(${a}) scale(${1 - Math.abs(i - 1.5) * 0.12})`} fill={`url(#${id}${i % 2 ? "leaf" : "leaf2"})`} />)}</g>
      <g transform="translate(118 446)">{[-48, -14, 22].map((a, i) => <path key={a} d="M0 0C24-24 27-66 6-106C-21-74-24-28 0 0Z" transform={`rotate(${a})`} fill={`url(#${id}${i % 2 ? "leaf" : "leaf2"})`} />)}</g>
    </svg>
  );
}
const Parcel = () => (
  <svg viewBox="0 0 120 120" aria-hidden>
    <path d="M60 8L112 32L60 58L8 32Z" fill="var(--color-orange-light)" /><path d="M8 32L60 58V114L8 86Z" fill="var(--color-orange-deep)" /><path d="M112 32L60 58V114L112 86Z" fill="var(--color-orange)" />
    <path d="M34 20L86 45V63L72 70V52L20 26.500Z" fill="var(--color-card)" fillOpacity="0.85" /><path d="M70 96L98 82" stroke="var(--color-card)" strokeOpacity="0.8" strokeWidth="5" strokeLinecap="round" />
  </svg>
);
const Pin = () => <svg viewBox="0 0 60 80" aria-hidden><path d="M30 2C13 2 3 14 3 29C3 49 30 78 30 78C30 78 57 49 57 29C57 14 47 2 30 2Z" fill="var(--color-orange)" /><path d="M14 14C18 9 24 7 30 7" fill="none" stroke="var(--color-card)" strokeOpacity="0.6" strokeWidth="4" strokeLinecap="round" /><circle cx="30" cy="29" r="11" fill="var(--color-card)" /></svg>;

/** The customer panel in small. It names no price: those are only for signed-in customers. */
const Phone = () => (
  <div className="absolute start-1/2 top-[4%] h-[88%] w-[37%] translate-x-1/2 rotate-[8deg] rounded-[2.4rem] bg-linear-to-br from-steel to-navy-deep p-[1.4%] shadow-[0_40px_60px_-24px_var(--color-navy-deep)]">
    <div className="flex h-full flex-col overflow-hidden rounded-[2rem] bg-page text-[0.6rem] leading-4 text-ink ring-4 ring-navy-deep sm:text-[0.7rem]">
      <div className="area-side px-3 pt-4 pb-3"><span className="mx-auto mb-2.5 block h-1.5 w-12 rounded-full bg-white/30" /><span className="flex items-center gap-1.5 font-bold"><Mark className="size-5" />پارت سیمرغ</span><span className="mt-2.5 flex h-7 items-center gap-1.5 rounded-lg bg-card px-2 text-muted"><Search className="size-3" />نام یا کد قطعه</span></div>
      <div className="grid flex-1 content-start gap-1.5 p-2">
        {([["disc", "دیسک ترمز"], ["shock", "کمک‌فنر"], ["plug", "شمع موتور"], ["gears", "تسمه و پولی"]] as const).map(([art, label]) => <span key={art} className="flex items-center gap-2 rounded-xl bg-card p-1.5 shadow-card"><PartArt kind={art} className="size-8 shrink-0 p-0.5" /><span className="flex-1 font-bold whitespace-nowrap text-title">{label}<span className="mt-1 block h-1.5 w-3/5 rounded-full bg-line" /></span><span className="grid size-5 place-items-center rounded-md bg-button text-button-ink">+</span></span>)}
      </div>
      <div className="flex justify-around bg-card py-2.5 text-muted">{[House, PackageSearch, ShoppingCart, ReceiptText].map((Icon, i) => <Icon key={i} className={i ? "size-4" : "size-4 text-title"} />)}</div>
    </div>
  </div>
);

export function WebApp() {
  const [guide, setGuide] = useState(false);
  return (
    <section className="mt-12 overflow-hidden bg-card sm:mt-16 [@media(display-mode:standalone)]:hidden" aria-labelledby="web-app">
      <div className="wrap grid items-center gap-8 py-12 sm:py-16 lg:grid-cols-2 lg:gap-12">
        <Reveal>
          <h2 id="web-app" className="text-[1.7rem] leading-snug font-black sm:text-5xl sm:leading-snug">سفارش قطعه، راحت‌تر و سریع‌تر با وب‌اپلیکیشن سیمرغ</h2>
          <p className="mt-4 max-w-xl leading-8 text-muted sm:text-lg sm:leading-9">برای تجربهٔ بهتر با سایت، نسخهٔ وب‌اپلیکیشن را نصب کنید. قیمت، سفارش و حساب شما با یک آیکن روی گوشی باز می‌شود.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-14 w-full px-6 text-base sm:w-auto sm:text-lg"><Link href="/login" onClick={() => offerInstall("app")}><Globe className="size-5!" />ورود به نسخهٔ وب‌اپلیکیشن</Link></Button>
            <Button size="lg" variant="outline" className="h-14 w-full px-6 text-base sm:w-auto sm:text-lg" onClick={() => setGuide(true)}><Download className="size-5!" />راهنمای نصب</Button>
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="relative mx-auto aspect-[600/520] w-full max-w-[36rem]" aria-hidden>
            <Scenery />
            <Phone />
            <PartArt kind="disc" className={`${FLOAT} end-[1%] top-[30%] w-[21%]`} />
            <PartArt kind="shock" className={`${FLOAT} start-[11%] top-[-1%] w-[18%]`} />
            <span className={`${FLOAT} start-[9%] top-[37%] w-[19%]`} style={float(5, 2)}><Parcel /></span>
            <span className={`${FLOAT} end-[22%] top-[-1%] w-[9%]`} style={float(4, 1)}><Pin /></span>
            <PartArt kind="gears" className={`${FLOAT} end-[10%] top-[66%] w-[17%]`} />
            <Wheel feathers={10} className="moves absolute start-[4%] top-[20%] w-[8%] animate-turn text-orange [animation-duration:12s]" />
            <Wheel feathers={10} className="moves absolute end-[7%] top-[8%] w-[6%] animate-turn text-steel-deep [animation-duration:16s]" />
          </div>
        </Reveal>
      </div>
      {guide && <InstallGuide open onClose={() => setGuide(false)} />}
    </section>
  );
}
