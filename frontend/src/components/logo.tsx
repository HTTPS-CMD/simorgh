import { cn } from "@/lib/cn";
import { Mark } from "./brand";

export function Logo({ name, src, light }: { name: string; src?: string | null; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-bold", light ? "text-white" : "text-title")}>
      {src ? <img src={src} alt="" className="h-10 w-auto max-w-36 object-contain" /> : <Mark />}
      <span className="leading-tight">{name}</span>
    </span>
  );
}
