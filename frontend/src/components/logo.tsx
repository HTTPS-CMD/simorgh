import { cn } from "@/lib/cn";

/** Temporary mark (three feathers). The company uploads its own logo in Settings and it replaces this everywhere. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9 shrink-0", className)} aria-hidden>
      <path d="M6 40C6 22 18 8 42 6c-1 9-5 16-12 20C22 31 13 33 6 40Z" fill="#EA8B2D" />
      <path d="M12 42c3-8 10-12 18-14 5-1 8-3 11-6 0 11-9 20-29 20Z" fill="currentColor" />
      <path d="M12 30c5-9 13-15 23-18" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".75" />
    </svg>
  );
}
export function Logo({ name, src, light }: { name: string; src?: string | null; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-bold", light ? "text-white" : "text-navy")}>
      {src ? <img src={src} alt="" className="h-10 w-auto max-w-36 object-contain" /> : <Mark />}
      <span className="leading-tight">{name}</span>
    </span>
  );
}
