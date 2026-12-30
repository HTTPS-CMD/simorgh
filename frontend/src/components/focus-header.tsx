import Link from "next/link";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";

/** Pages with one job (sign-in, payment, errors) have only the logo at the top, in the middle, and at most one way back. */
export function FocusHeader({ name, logo, children, className }: { name: string; logo?: string | null; children?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("no-print relative flex justify-center px-4 pt-8 pb-6 sm:pt-12", className)}>
      {children && <div className="absolute start-2 top-3 sm:start-6 sm:top-12">{children}</div>}
      <Link href="/" className="rounded-lg"><Logo name={name} src={logo} size="lg" /></Link>
    </header>
  );
}
