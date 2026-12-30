import { CREST, HEAD } from "@/lib/brand";
import { cn } from "@/lib/cn";

/** The sign of the company: an open-end spanner whose jaw is Simorgh's beak, a nut for the eye and three feathers. Uploading a logo in Settings replaces it. */
export const Mark = ({ className, mono }: { className?: string; mono?: boolean }) => (
  <svg viewBox="0 0 64 64" className={cn("size-10 shrink-0", className)} aria-hidden><path fill="currentColor" fillRule="evenodd" d={HEAD} /><path fill={mono ? "currentColor" : "var(--color-orange)"} d={CREST} /></svg>
);

const circle = (r: number, x = 0, y = 0) => `M${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}Z`;
const round = (n: number, r: number, size: number, from = 0) => Array.from({ length: n }, (_, i) => { const a = ((360 / n) * i + from) * (Math.PI / 180); return circle(size, Math.round(r * Math.cos(a) * 100) / 100, Math.round(r * Math.sin(a) * 100) / 100); }).join("");
const ROTOR = circle(50) + circle(24) + round(18, 44, 1.7) + round(18, 38, 1.7, 7) + round(18, 32, 1.7, 14) + circle(20) + circle(7) + round(5, 13.5, 2.2);
/** A drilled brake disc, seen from the front. It turns behind large areas. */
export const Rotor = ({ className }: { className?: string }) => <svg viewBox="-50 -50 100 100" className={className} aria-hidden><path fill="currentColor" fillRule="evenodd" d={ROTOR} /></svg>;
/** A nut: the small sign between words and before list items. */
export const Nut = ({ className }: { className?: string }) => <svg viewBox="-50 -50 100 100" className={className} aria-hidden><path fill="currentColor" fillRule="evenodd" d={`M50 0L25 43.3L-25 43.3L-50 0L-25-43.3L25-43.3Z${circle(23)}`} /></svg>;

const spin = { transformBox: "fill-box", transformOrigin: "center" } as const;
const teeth = (n: number, r: number) => Array.from({ length: n }, (_, i) => <rect key={i} x={-r * 0.13} y={-r * 1.2} width={r * 0.26} height={r * 0.4} rx={r * 0.05} transform={`rotate(${(360 / n) * i})`} />);

export type ArtKind = "none" | "disc" | "shock" | "plug" | "gears";
/** Moving drawings of parts for banners and cards. They are decoration: the text beside them says everything. `--art` replaces the accent on an orange ground. */
export function PartArt({ kind, className }: { kind: ArtKind; className?: string }) {
  if (kind === "none") return null;
  return (
    <svg viewBox="-60 -60 120 120" className={cn("overflow-visible", className)} aria-hidden>
      {kind === "disc" && <>
        <g className="moves animate-turn [animation-duration:14s]" style={spin}>
          <circle r="50" fill="var(--color-steel-soft)" /><circle r="50" fill="none" stroke="#fff" strokeWidth="2" /><circle r="45" fill="var(--color-steel)" />
          {Array.from({ length: 30 }, (_, i) => <circle key={i} r="1.9" cx={i % 2 ? 39 : 33} transform={`rotate(${i * 12})`} fill="var(--color-navy-deep)" />)}
          <circle r="24" fill="var(--color-navy)" /><circle r="24" fill="none" stroke="#fff" strokeWidth="1.5" /><circle r="8" fill="var(--color-navy-deep)" />
          {[0, 72, 144, 216, 288].map((a) => <circle key={a} r="2.6" cy="-16" transform={`rotate(${a})`} fill="#fff" />)}
        </g>
        <path d="M22-51C45-41 58-18 55 12L36 9C38-10 30-25 14-33Z" fill="var(--art, var(--color-orange))" /><path d="M29-41C41-32 47-18 47-2" fill="none" stroke="var(--color-navy-deep)" strokeWidth="2.4" strokeLinecap="round" />
      </>}
      {kind === "shock" && <g transform="rotate(24)">
        <rect x="-5" y="-56" width="10" height="40" rx="3" fill="var(--color-steel)" /><circle cy="-56" r="6" fill="var(--color-navy)" stroke="#fff" strokeWidth="2" />
        <rect x="-11" y="6" width="22" height="42" rx="5" fill="var(--color-navy)" stroke="#fff" strokeWidth="1.5" /><circle cy="54" r="7" fill="var(--color-navy)" stroke="#fff" strokeWidth="2" />
        <g className="moves animate-pump" style={{ transformBox: "fill-box", transformOrigin: "bottom" }}>
          {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M-19 ${-38 + i * 11}L19 ${-31 + i * 11}`} stroke="var(--art, var(--color-orange))" strokeWidth="6.5" strokeLinecap="round" />)}
          <rect x="-22" y="-47" width="44" height="6" rx="3" fill="#fff" />
        </g>
        <rect x="-22" y="28" width="44" height="6" rx="3" fill="#fff" />
      </g>}
      {kind === "plug" && <g transform="rotate(-24)">
        <rect x="-4" y="-56" width="8" height="12" rx="2" fill="var(--color-steel)" /><path d="M-9-44H9L11-10H-11Z" fill="#fff" /><path d="M-10-34H10M-10.500-25H10.500M-11-16H11" stroke="var(--color-steel)" strokeWidth="2" />
        <path d="M-18-10H18V4L12 8H-12L-18 4Z" fill="var(--color-navy)" stroke="#fff" strokeWidth="1.5" /><rect x="-11" y="8" width="22" height="24" fill="var(--color-steel)" />
        <path d="M-11 13H11M-11 19H11M-11 25H11" stroke="var(--color-navy)" strokeWidth="1.6" /><rect x="-2.500" y="32" width="5" height="7" fill="#fff" /><path d="M9 32V48H-3" fill="none" stroke="var(--color-steel)" strokeWidth="4" />
        <path className="moves animate-spark" style={spin} d="M0 38l3 6 8-3-5 7 6 6-8 0-3 8-3-8-8 0 6-6-5-7 7 3Z" fill="var(--art, var(--color-orange))" />
      </g>}
      {kind === "gears" && <>
        <g transform="translate(-14 10)"><g className="moves animate-turn [animation-duration:18s]" style={spin} fill="var(--art, var(--color-orange))">{teeth(12, 32)}<circle r="32" /><circle r="22" fill="var(--color-navy-deep)" /><circle r="8" />{[0, 60, 120].map((a) => <rect key={a} x="-24" y="-3" width="48" height="6" transform={`rotate(${a})`} />)}</g></g>
        <g transform="translate(29 -27)"><g className="moves animate-turn-back [animation-duration:12s]" style={spin} fill="var(--color-steel-soft)">{teeth(8, 20)}<circle r="20" /><circle r="8" fill="var(--color-navy)" /></g></g>
      </>}
    </svg>
  );
}
