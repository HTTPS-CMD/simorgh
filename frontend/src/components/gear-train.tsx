"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

export type Phase = "idle" | "busy" | "error" | "done";
const EVENT = "simorgh-gears";
/** Forms tell the gears what is going on. */
export const turnGears = (phase: Phase) => window.dispatchEvent(new CustomEvent<Phase>(EVENT, { detail: phase }));

const M = 9, at = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
const hole = (r: number, x = 0, y = 0) => `M${(x + r).toFixed(1)} ${y.toFixed(1)}A${r} ${r} 0 1 1 ${(x - r).toFixed(1)} ${y.toFixed(1)}A${r} ${r} 0 1 1 ${(x + r).toFixed(1)} ${y.toFixed(1)}Z`;
function gear(teeth: number) {
  const pitch = (M * teeth) / 2, step = (Math.PI * 2) / teeth, out = pitch + M * 0.85, root = pitch - M;
  const rim = Array.from({ length: teeth }, (_, i) => { const c = i * step; return `${i ? "L" : "M"}${at(root, c - step * 0.32)}L${at(out, c - step * 0.15)}L${at(out, c + step * 0.15)}L${at(root, c + step * 0.32)}`; }).join("");
  const windows = teeth > 18 ? Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return hole(pitch * 0.2, Math.cos(a) * pitch * 0.58, Math.sin(a) * pitch * 0.58); }).join("") : "";
  return `${rim}Z${windows}${hole(pitch * (teeth > 18 ? 0.16 : 0.34))}`;
}
/** Teeth, the direction to the next gear in degrees, and the colour. */
const TRAIN: [number, number, string][] = [
  [36, -22, "var(--color-steel-soft)"], [16, 24, "var(--color-steel-deep)"], [44, -18, "var(--color-steel-soft)"], [20, 17, "var(--color-navy)"], [30, -26, "var(--color-steel)"], [13, 26, "var(--color-orange)"], [40, 0, "var(--color-steel-soft)"],
];
/** Each gear is placed on the pitch circle of the one before and turned so that its teeth fall into the gaps. */
const GEARS = (() => {
  let x = 120, y = 215, phase = 0;
  return TRAIN.map(([teeth, , fill], i) => {
    if (i) {
      const [before, angle] = TRAIN[i - 1], far = (M * (before + teeth)) / 2, a = (angle * Math.PI) / 180;
      x += far * Math.cos(a); y += far * Math.sin(a);
      const p = (((angle - phase) / (360 / before)) % 1 + 1) % 1;
      phase = angle + 180 - (0.5 - p) * (360 / teeth);
    }
    return { teeth, fill, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, phase: Math.round(phase * 100) / 100, back: i % 2 === 1, d: gear(teeth) };
  });
})();
const SPEED: Record<Phase, number> = { idle: 1, busy: 7, error: -5, done: 12 };

/** A gear train along the bottom of the sign-in pages. It idles, works while the server answers, slips back on an error and runs on success. */
export function GearTrain({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let frame = 0, rate = 1, goal = 1, calm: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      rate += (goal - rate) * 0.14;
      if (Math.abs(goal - rate) < 0.02) rate = goal;
      ref.current?.getAnimations({ subtree: true }).forEach((a) => { a.playbackRate = rate; });
      frame = rate === goal ? 0 : requestAnimationFrame(step);
    };
    const hear = (e: Event) => {
      const phase = (e as CustomEvent<Phase>).detail;
      goal = SPEED[phase];
      clearTimeout(calm);
      if (phase === "error") calm = setTimeout(() => { goal = 1; if (!frame) frame = requestAnimationFrame(step); }, 420);
      if (!frame) frame = requestAnimationFrame(step);
    };
    window.addEventListener(EVENT, hear);
    return () => { window.removeEventListener(EVENT, hear); cancelAnimationFrame(frame); clearTimeout(calm); };
  }, []);
  return (
    <svg ref={ref} viewBox="0 0 1440 260" preserveAspectRatio="xMidYMax slice" className={cn("pointer-events-none block w-full overflow-visible", className)} aria-hidden>
      {GEARS.map((g, i) => (
        <g key={i} transform={`translate(${g.x} ${g.y})`}>
          <g className={cn("moves", g.back ? "animate-turn-back" : "animate-turn")} style={{ animationDuration: `${g.teeth * 1.5}s`, transformOrigin: "0 0" }}><path d={g.d} transform={`rotate(${g.phase})`} fill={g.fill} fillRule="evenodd" /></g>
        </g>
      ))}
    </svg>
  );
}
