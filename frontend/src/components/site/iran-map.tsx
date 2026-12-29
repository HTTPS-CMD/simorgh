"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { IRAN_PROVINCES, IRAN_VIEWBOX } from "@/lib/iran-map";

export type MapPoint = { code: string; label: string; detail?: string };

/** `covered` comes from Settings. `points` can carry cities, representatives or customers later; each sits on its province. */
export function IranMap({ provinces, covered, points = [], alive }: { provinces: { code: string; name: string }[]; covered: string[]; points?: MapPoint[]; /** Soft pulses over the covered provinces. */ alive?: boolean }) {
  const names = Object.fromEntries(provinces.map((p) => [p.code, p.name]));
  const on = new Set(covered);
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-center">
      <svg viewBox={IRAN_VIEWBOX} className="w-full" role="img" aria-label={`نقشهٔ ایران؛ ${covered.length.toLocaleString("fa-IR")} استان تحت پوشش پخش`}>
        {IRAN_PROVINCES.map((p) => (
          <path key={p.code} d={p.d} onPointerEnter={() => setActive(p.code)} onPointerLeave={() => setActive(null)} strokeWidth={1.5}
            className={cn("stroke-white transition-colors duration-150", on.has(p.code) ? "fill-navy" : "fill-[#c9cfee]", active === p.code && (on.has(p.code) ? "fill-orange" : "fill-[#aab2e6]"))}>
            <title>{`${names[p.code] ?? ""}${on.has(p.code) ? "، تحت پوشش" : ""}`}</title>
          </path>
        ))}
        {alive && IRAN_PROVINCES.filter((p) => on.has(p.code)).map((p, i) => (
          <g key={p.code} transform={`translate(${p.x} ${p.y})`} className="pointer-events-none"><circle r={9} className="moves animate-pulse-ring fill-orange" style={{ animationDelay: `${(i % 6) * 0.4}s`, transformBox: "fill-box", transformOrigin: "center" }} /><circle r={4.5} className="fill-orange" /></g>
        ))}
        {points.map((pt) => { const p = IRAN_PROVINCES.find((x) => x.code === pt.code); return p && <circle key={pt.label} cx={p.x} cy={p.y} r={7} className="fill-orange stroke-white" strokeWidth={2}><title>{pt.label}{pt.detail ? `، ${pt.detail}` : ""}</title></circle>; })}
      </svg>
      <div>
        <h3 className="mb-3 text-base">استان‌های تحت پوشش</h3>
        <ul className="grid grid-cols-2 gap-x-6 text-sm">
          {provinces.filter((p) => on.has(p.code)).map((p) => (
            <li key={p.code} onPointerEnter={() => setActive(p.code)} onPointerLeave={() => setActive(null)} className={cn("border-b py-2.5 transition-colors", active === p.code && "text-orange-ink")}>{p.name}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
