"use client";
import { ArrowLeft } from "lucide-react";
import { animate, motion, type MotionValue, useInView, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { PartArt, Rotor } from "@/components/brand";
import type { Banner } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { Go } from "./hero";

type Way = "rise" | "start" | "end" | "grow" | "drop" | "fade";
/** Comes in once when it is reached. The page is complete without it: see [data-reveal] in globals.css. */
export function Reveal({ children, delay = 0, way = "rise", className }: { children: React.ReactNode; delay?: number; way?: Way; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    (window as { simorghAlive?: boolean }).simorghAlive = true;
    const eye = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { node.dataset.seen = ""; eye.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    // Whatever is above the fold of a page opened half-way down has been passed already.
    if (node.getBoundingClientRect().bottom < 0) node.dataset.seen = ""; else eye.observe(node);
    return () => eye.disconnect();
  }, []);
  return <div ref={ref} data-reveal={way} style={delay ? ({ "--wait": `${Math.round(delay * 1000)}ms` } as React.CSSProperties) : undefined} className={className}>{children}</div>;
}

const CARD = { blue: "area-blue", orange: "area-flame", light: "area-pale" } as const;
export function PromoCards({ banners }: { banners: Banner[] }) {
  return (
    <ul className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
      {banners.map((b, i) => {
        const body = b.image_only && b.image ? <img src={b.image} alt={b.title} loading="lazy" className="aspect-[16/10] size-full object-cover" /> : (
          <>
            <Rotor className={cn("moves absolute -start-24 -bottom-28 size-80 animate-turn [animation-duration:90s]", b.theme === "blue" ? "text-white/8" : "text-current/7")} />
            <span className="relative block max-w-[72%]"><span className="block text-2xl leading-snug font-black sm:text-3xl">{b.title}</span>{b.highlight && <span className={cn("mt-1 block font-extrabold sm:text-lg", "text-glow")}>{b.highlight}</span>}{b.subtitle && <span className="mt-3 block text-sm leading-7">{b.subtitle}</span>}</span>
            {b.link && <span className="relative mt-auto inline-flex items-center gap-2 pt-5 font-extrabold">{b.button_label || "بیشتر ببینید"}<ArrowLeft className="size-4.5 transition-transform duration-300 group-hover:-translate-x-1.5" aria-hidden /></span>}
            {b.image ? <img src={b.image} alt="" loading="lazy" className="leaf absolute -end-6 -bottom-6 size-36 object-cover transition-transform duration-500 group-hover:scale-110" />
              : <PartArt kind={b.art} className={cn("absolute end-1 bottom-2 size-28 transition-transform duration-500 ease-spring group-hover:-translate-y-2 group-hover:scale-110 sm:size-32", b.theme === "orange" && "[--art:var(--color-flame-ink)]")} />}
          </>
        );
        const look = cn("group leaf-sm relative flex h-full min-h-60 flex-col overflow-hidden shadow-card transition-shadow duration-300 hover:shadow-lift", !b.image_only && "p-6 sm:p-7", CARD[b.theme]);
        return <li key={b.id}><Reveal way="grow" delay={i * 0.08} className="h-full">{b.link ? <Go href={b.link} className={look}>{body}</Go> : <div className={look}>{body}</div>}</Reveal></li>;
      })}
    </ul>
  );
}

/** A row that glides by. Hover, focus and the pause button hold it; the second copy is only there for the eye. */
export function Glide({ children, seconds, back, className }: { children: React.ReactNode; seconds: number; back?: boolean; className?: string }) {
  return (
    <div className="overflow-hidden py-3">
      <div className={cn("moves flex w-max animate-glide focus-within:[animation-play-state:paused] hover:[animation-play-state:paused]", back && "[animation-direction:reverse]", className)} style={{ animationDuration: `${seconds}s` }}>
        <ul className="flex shrink-0">{children}</ul><ul className="flex shrink-0" aria-hidden inert>{children}</ul>
      </div>
    </div>
  );
}

/** The real number is in the page from the start; it only runs up to it once it is seen. */
export function Count({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null), seen = useInView(ref, { once: true, margin: "0px 0px -15% 0px" }), still = useReducedMotion();
  useEffect(() => {
    if (!seen || still || !ref.current) return;
    const node = ref.current;
    const run = animate(0, value, { duration: 1.4, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { node.textContent = formatNumber(Math.round(v)); } });
    return () => { run.stop(); node.textContent = formatNumber(value); };
  }, [seen, still, value]);
  return <span ref={ref}>{formatNumber(value)}</span>;
}

/** Steps joined by a line that fills as the visitor reads down. */
export function Steps({ items }: { items: readonly (readonly [string, string])[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 55%"] });
  return (
    <ol ref={ref} className="relative mt-6">
      <span className="absolute start-6 top-6 bottom-16 w-0.5 -translate-x-px bg-line" aria-hidden /><motion.span style={{ scaleY: scrollYProgress }} className="absolute start-6 top-6 bottom-16 w-0.5 origin-top bg-orange" aria-hidden />
      {items.map(([title, text], i) => <li key={title} className="relative grid grid-cols-[4.5rem_1fr] py-4"><span className="grid size-12 place-items-center rounded-full bg-navy text-lg font-black text-white shadow-[0_0_0_6px_var(--color-card)]">{formatNumber(i + 1)}</span><div><h3 className="text-lg sm:text-xl">{title}</h3><p className="mt-1 leading-7 text-muted">{text}</p></div></li>)}
    </ol>
  );
}

// ---------------------------------------------------------------- brake taken apart
type Piece = { name: string; at: number; href?: string; draw: React.ReactNode };
const Ring = ({ r, depth, face, side, children }: { r: number; depth: number; face: string; side: string; children?: React.ReactNode }) => (
  <><path d={`M0 ${-r}H${depth}A${r * 0.34} ${r} 0 0 1 ${depth} ${r}H0Z`} fill={side} /><ellipse rx={r * 0.34} ry={r} fill={face} />{children}</>
);
const holes = (n: number, r: number, size: number, fill: string) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return <ellipse key={i} cx={Math.round(Math.cos(a) * r * 34) / 100} cy={Math.round(Math.sin(a) * r * 100) / 100} rx={size * 0.45} ry={size} fill={fill} />; });
const DRAW = [
  <Ring key="hub" r={46} depth={34} face="var(--color-steel)" side="var(--color-steel-deep)">{holes(5, 31, 5, "var(--color-navy-deep)")}<ellipse rx="7" ry="18" fill="var(--color-navy-deep)" /></Ring>,
  <Ring key="disc" r={104} depth={16} face="var(--color-steel-soft)" side="var(--color-steel)">{holes(24, 84, 4, "var(--color-steel-deep)")}{holes(24, 66, 4, "var(--color-steel-deep)")}<ellipse rx="16" ry="46" fill="var(--color-steel-deep)" /><ellipse rx="7" ry="20" fill="var(--color-navy-deep)" /></Ring>,
  <g key="pad"><path d="M0-62C22-54 34-30 36 0C34 30 22 54 0 62L-8 40C6 28 10 14 10 0C10-14 6-28-8-40Z" fill="var(--color-navy-deep)" /><path d="M-8-62C14-54 26-30 28 0C26 30 14 54-8 62L-16 40C-2 28 2 14 2 0C2-14-2-28-16-40Z" fill="var(--color-orange-light)" /></g>,
  <g key="caliper"><path d="M-10-84C36-80 62-44 64 0C62 44 36 80-10 84L-14 58C10 48 20 26 20 0C20-26 10-48-14-58Z" fill="var(--color-orange-deep)" /><path d="M-22-84C24-80 50-44 52 0C50 44 24 80-22 84L-26 58C-2 48 8 26 8 0C8-26-2-48-26-58Z" fill="var(--color-orange)" /><ellipse cx="30" cy="-24" rx="6" ry="12" fill="var(--color-navy-deep)" /><ellipse cx="30" cy="24" rx="6" ry="12" fill="var(--color-navy-deep)" /></g>,
];

function Part({ piece, open, index }: { piece: Piece; open: MotionValue<number>; index: number }) {
  const x = useTransform(open, [0, 1], [0, piece.at]), shown = useTransform(open, [0.45, 0.85], [0, 1]);
  return <motion.g style={{ x }}>{DRAW[index]}<motion.g style={{ opacity: shown }}><path d="M8 112V142" stroke="var(--color-orange)" strokeWidth="2" /><circle cx="8" cy="112" r="4" fill="var(--color-orange)" /><text x="8" y="168" textAnchor="middle" fill="var(--color-white)" fontSize="19" fontWeight="800">{piece.name}</text></motion.g></motion.g>;
}

/** A brake that comes apart as it scrolls into view. The links below say the same thing in words. */
export function BrakeStory({ links }: { links: { name: string; href: string }[] }) {
  const ref = useRef<HTMLDivElement>(null), still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 95%", "center 50%"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 26 });
  const done = useTransform(() => (still ? 1 : smooth.get()));
  const pieces = ["توپی چرخ", "دیسک ترمز", "لنت ترمز", "کالیپر"].map((name, i) => ({ name, at: [-285, -90, 110, 290][i], draw: DRAW[i] }));
  return (
    <section ref={ref} aria-labelledby="brake" className="relative isolate overflow-hidden area-story">
      <Rotor className="moves absolute start-1/2 top-1/2 -z-10 size-[70rem] translate-x-1/2 -translate-y-1/2 text-white/5" />
      <div className="wrap py-14 sm:py-20">
        <div className="text-center"><h2 id="brake" className="text-3xl text-white sm:text-5xl sm:leading-snug">هر قطعه، <span className="text-glow">سر جای خودش</span></h2><p className="mx-auto mt-3 max-w-xl leading-8 text-white/85 sm:text-lg">از لنت تا کالیپر را جدا از هم پیدا کنید و همه را در یک سفارش بگیرید.</p></div>
        <svg viewBox="-400 -130 800 310" className="mx-auto mt-4 w-full max-w-5xl" aria-hidden>
          <path d="M-390 0H390" stroke="var(--color-white)" strokeOpacity=".25" strokeWidth="1.5" strokeDasharray="7 9" />
          {pieces.map((p, i) => <Part key={p.name} piece={p} open={done} index={i} />)}
        </svg>
        {links.length > 0 && <ul className="mt-6 flex flex-wrap justify-center gap-2.5">{links.map((l) => <li key={l.href}><Link href={l.href} className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-6 font-bold transition-colors duration-200 hover:border-orange hover:bg-orange hover:text-on-orange">{l.name}</Link></li>)}</ul>}
      </div>
    </section>
  );
}
