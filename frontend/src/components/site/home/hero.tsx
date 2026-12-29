"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { PartArt, Wheel } from "@/components/brand";
import { SPRING } from "@/components/motion/presets";
import { Button } from "@/components/ui/button";
import type { Banner, HomeContent, Notice } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { StillButton } from "./still";

const LOOK = {
  blue: { bg: "#020c79", text: "text-white", accent: "text-orange", soft: "text-white/85", wheel: "text-white/7", ring: "border-white/25 hover:bg-white/12", track: "bg-white/25" },
  orange: { bg: "#ff7c01", text: "text-navy-deep", accent: "text-white", soft: "text-navy-deep", wheel: "text-navy/12", ring: "border-navy/30 hover:bg-navy/10", track: "bg-navy/25" },
  light: { bg: "#e6e9fb", text: "text-navy", accent: "text-orange-ink", soft: "text-ink", wheel: "text-navy/8", ring: "border-navy/20 hover:bg-navy/8", track: "bg-navy/15" },
} as const;
const line = { hidden: { opacity: 0, y: 36 }, shown: { opacity: 1, y: 0, transition: SPRING.soft } };

/** Banners come from the panel. Each stays for the time set there; hovering, focus and the pause button hold it. */
export function Hero({ banners, seconds, notices, noticeSeconds, heading }: { banners: Banner[]; seconds: number; notices: Notice[]; noticeSeconds: HomeContent["notice_seconds"]; heading: string }) {
  const [at, setAt] = useState(0);
  const slide = banners[at] ?? banners[0], look = LOOK[slide.theme], many = banners.length > 1;
  const go = (step: number) => setAt((i) => (i + step + banners.length) % banners.length);
  return (
    <section aria-roledescription={many ? "carousel" : undefined} aria-label="پیشنهادها و خبرها" className="group/hero relative overflow-x-clip">
      <motion.div className={cn("relative isolate touch-pan-y overflow-hidden pb-14 sm:pb-20", look.text)} initial={false} animate={{ backgroundColor: look.bg }} transition={{ duration: 0.6 }}
        onPanEnd={(_, info) => { if (many && Math.abs(info.offset.x) > 70 && Math.abs(info.offset.x) > Math.abs(info.offset.y) * 1.5) go(info.offset.x > 0 ? 1 : -1); }}>
        <div className="pointer-events-none absolute -end-[22rem] -top-[14rem] -z-10 size-[58rem] sm:-end-52 lg:-end-32 lg:-top-32"><Wheel className={cn("moves size-full animate-turn transition-colors duration-500 [animation-duration:120s]", look.wheel)} /></div>
        <div className="wrap pt-6 sm:pt-9"><h1 className={cn("text-sm font-bold sm:text-base", look.soft)}>{heading}</h1></div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={slide.id} role={many ? "group" : undefined} aria-roledescription={many ? "slide" : undefined} aria-label={many ? `${toFa(at + 1)} از ${toFa(banners.length)}` : undefined}
            initial="hidden" animate="shown" exit={{ opacity: 0, transition: { duration: 0.18 } }} variants={{ shown: { transition: { staggerChildren: 0.08 } } }}>
            {slide.image_only && slide.image ? (
              <motion.div variants={line} className="wrap pt-5">
                <Target href={slide.link} label={slide.title} className="block overflow-hidden rounded-3xl leaf"><picture>{slide.mobile_image && <source media="(max-width: 640px)" srcSet={slide.mobile_image} />}<img src={slide.image} alt={[slide.title, slide.highlight].filter(Boolean).join(" ")} fetchPriority={at === 0 ? "high" : undefined} className="max-h-[34rem] min-h-52 w-full object-cover" /></picture></Target>
              </motion.div>
            ) : (
              <div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-8 pt-4 lg:min-h-[27rem] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
                <div>
                  <h2 className="text-[2.1rem] leading-[1.4]! font-black text-current sm:text-6xl lg:text-[4.1rem]">
                    <motion.span variants={line} className="block">{slide.title}</motion.span>{slide.highlight && <motion.span variants={line} className={cn("block", look.accent)}>{slide.highlight}</motion.span>}
                  </h2>
                  {slide.subtitle && <motion.p variants={line} className={cn("mt-4 max-w-xl leading-8 sm:text-xl sm:leading-10", look.soft)}>{slide.subtitle}</motion.p>}
                  {slide.link && <motion.div variants={line} className="mt-6"><Button asChild size="lg" variant={slide.theme === "orange" ? "navy" : "primary"} className="h-14 px-8 text-lg"><Go href={slide.link}>{slide.button_label || "بیشتر ببینید"}<ArrowLeft /></Go></Button></motion.div>}
                </div>
                {(slide.image || slide.art !== "none") && (
                  <motion.div variants={{ hidden: { opacity: 0, scale: 0.9, rotate: -4 }, shown: { opacity: 1, scale: 1, rotate: 0, transition: SPRING.soft } }} className="relative mx-auto w-full max-w-[36rem]">
                    {slide.image && <picture>{slide.mobile_image && <source media="(max-width: 640px)" srcSet={slide.mobile_image} />}<img src={slide.image} alt="" fetchPriority={at === 0 ? "high" : undefined} className="leaf aspect-[16/10] w-full object-cover lg:aspect-[5/4]" /></picture>}
                    <PartArt kind={slide.art} className={cn(slide.theme === "orange" && !slide.image && "[--art:#020c79]", "drop-shadow-[0_18px_24px_rgb(1_7_77/0.35)]", slide.image ? "absolute -start-2 -bottom-8 w-[38%] sm:-start-10 lg:-start-14" : "mx-auto w-3/5")} />
                  </motion.div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="wrap mt-10 flex items-center gap-2 sm:mt-8">
          <StillButton className={cn("border", look.ring)} />
          {many && <>
            <button type="button" aria-label="بنر قبلی" onClick={() => go(-1)} className={cn("grid size-11 place-items-center rounded-full border transition-colors", look.ring)}><ArrowRight className="size-4.5" aria-hidden /></button>
            <button type="button" aria-label="بنر بعدی" onClick={() => go(1)} className={cn("grid size-11 place-items-center rounded-full border transition-colors", look.ring)}><ArrowLeft className="size-4.5" aria-hidden /></button>
            <div className="flex">{banners.map((b, i) => (
              <button key={b.id} type="button" aria-label={`بنر ${toFa(i + 1)}: ${b.title}`} aria-current={i === at || undefined} onClick={() => setAt(i)} className="grid h-11 place-items-center px-1">
                <span className={cn("block h-1.5 overflow-hidden rounded-full transition-[width] duration-300", look.track, i === at ? "w-14" : "w-5")}>
                  {i === at && <span key={at} onAnimationEnd={() => go(1)} className="moves block h-full origin-right animate-fill rounded-full bg-current group-focus-within/hero:[animation-play-state:paused] group-hover/hero:[animation-play-state:paused]" style={{ animationDuration: `${seconds}s` }} />}
                </span>
              </button>
            ))}</div>
          </>}
        </div>
      </motion.div>
      {notices.length > 0 && <NoticeBar notices={notices} seconds={noticeSeconds} dark={slide.theme === "orange"} />}
    </section>
  );
}

function Go({ href, ...props }: { href: string } & Omit<React.ComponentProps<"a">, "href">) {
  return href.startsWith("/") ? <Link href={href} {...props} /> : <a href={href} {...props} {...(href.startsWith("https:") ? { target: "_blank", rel: "noopener" } : {})} />;
}
const Target = ({ href, label, className, children }: { href: string; label: string; className: string; children: React.ReactNode }) => (href ? <Go href={href} aria-label={label} className={className}>{children}</Go> : <div className={className}>{children}</div>);
export { Go };

/** The announcements run once around in `seconds`. The second copy only fills the gap, so screen readers and Tab skip it. */
function NoticeBar({ notices, seconds, dark }: { notices: Notice[]; seconds: number; dark: boolean }) {
  // A short list is repeated until it is wider than any screen.
  const row = Array.from({ length: Math.max(1, Math.ceil(6 / notices.length)) }).flatMap(() => notices);
  const copy = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined} inert={hidden}>
      {row.map((n, i) => (
        <li key={i} className="flex items-center" aria-hidden={i >= notices.length || undefined}>
          {n.link ? <Go href={n.link} tabIndex={i >= notices.length ? -1 : undefined} className="px-6 py-3.5 underline-offset-8 hover:underline">{n.text}</Go> : <span className="px-6 py-3.5">{n.text}</span>}
          <Wheel feathers={10} className="moves size-5 animate-turn [animation-duration:8s]" />
        </li>
      ))}
    </ul>
  );
  return (
    <div role="region" aria-label="اعلان‌ها" className={cn("relative z-10 -mt-7 w-full overflow-hidden text-base font-extrabold whitespace-nowrap shadow-lift transition-colors duration-500 sm:-ms-[1%] sm:w-[102%] sm:-rotate-1 sm:text-lg", dark ? "bg-navy text-white" : "bg-orange text-navy-deep")}>
      <div className="moves flex w-max animate-glide focus-within:[animation-play-state:paused] hover:[animation-play-state:paused]" style={{ animationDuration: `${seconds}s` }}>{copy(false)}{copy(true)}</div>
    </div>
  );
}
