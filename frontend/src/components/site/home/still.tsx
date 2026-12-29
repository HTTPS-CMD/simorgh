"use client";
import { Pause, Play } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";

const KEY = "simorgh-still", listeners = new Set<() => void>();
const subscribe = (run: () => void) => { listeners.add(run); return () => { listeners.delete(run); }; };
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

/** Whether the visitor stopped everything on the page that moves by itself. The choice is remembered. */
export const useStill = () => useSyncExternalStore(subscribe, read, () => false);

export function StillArea({ children }: { children: React.ReactNode }) {
  return <div data-still={useStill() ? "" : undefined}>{children}</div>;
}
export function StillButton({ className }: { className?: string }) {
  const still = useStill(), Icon = still ? Play : Pause;
  const toggle = () => { try { localStorage.setItem(KEY, still ? "0" : "1"); } catch { /* private mode: the choice lasts for this visit only */ } listeners.forEach((run) => run()); };
  return <button type="button" onClick={toggle} aria-label={still ? "پخش حرکت‌های صفحه" : "توقف حرکت‌های صفحه"} className={cn("grid size-11 place-items-center rounded-full transition-colors", className)}><Icon className="size-4.5" aria-hidden /></button>;
}
