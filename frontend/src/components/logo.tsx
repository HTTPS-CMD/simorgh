import { BRAND_NAME, WORDS, WORDS_WIDTH } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { Mark } from "./brand";

const SIZE = { md: "h-10", lg: "h-14 sm:h-16" } as const;

/** The logo everywhere on the site and in the panels. `src` is a logo uploaded in Settings; a changed company name is written in type. */
export function Logo({ name, src, light, size = "md", className }: { name: string; src?: string | null; light?: boolean; size?: keyof typeof SIZE; className?: string }) {
  const drawn = !src && name === BRAND_NAME;
  return (
    <span className={cn("flex items-center gap-2 font-bold", light ? "text-white" : "text-title", className)}>
      {src ? <img src={src} alt="" className={cn("w-auto max-w-36 object-contain", SIZE[size])} /> : <Mark className={cn("w-auto", SIZE[size])} />}
      {drawn ? <svg viewBox={`0 0 ${WORDS_WIDTH} 64`} className={cn("w-auto shrink-0", SIZE[size])} role="img" aria-label={name}><path fill="currentColor" d={WORDS} /></svg> : <span className="leading-tight">{name}</span>}
    </span>
  );
}
