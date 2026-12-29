"use client";
import { Menu as MenuIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { homeFor, useSession } from "@/lib/session";
import { Logo } from "../logo";
import { Button } from "../ui/button";

const LINKS = [["/products", "قطعات"], ["/vehicles", "خودروها"], ["/brands", "برندها"], ["/about", "دربارهٔ ما"], ["/contact", "تماس"]] as const;

export function SiteHeader({ name, logo }: { name: string; logo: string | null }) {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const { user } = useSession();
  return (
    <header className="no-print sticky top-0 z-40 border-b bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-4 focus:py-2 focus:text-white">رفتن به محتوای صفحه</a>
      <div className="wrap flex h-18 items-center justify-between gap-6">
        <Link href="/"><Logo name={name} src={logo} /></Link>
        <nav aria-label="منوی اصلی" className="hidden lg:block">
          <ul className="flex gap-1">
            {LINKS.map(([href, label]) => (
              <li key={href}><Link href={href} aria-current={path.startsWith(href) ? "page" : undefined} className="relative flex h-18 items-center px-4 text-sm font-medium text-ink transition-colors after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:origin-right after:scale-x-0 after:bg-orange after:transition-transform hover:text-navy hover:after:scale-x-100 aria-[current]:text-navy aria-[current]:after:scale-x-100">{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {user ? <Button asChild variant="navy" className="hidden sm:inline-flex"><Link href={homeFor(user)}>ورود به پنل</Link></Button> : (
            <><Button asChild variant="ghost" className="hidden sm:inline-flex"><Link href="/login">ورود</Link></Button><Button asChild className="hidden sm:inline-flex"><Link href="/cooperate">درخواست همکاری</Link></Button></>
          )}
          <Button variant="ghost" size="icon" className="lg:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "بستن منو" : "باز کردن منو"} onClick={() => setOpenAt(open ? null : path)}>{open ? <X className="size-5!" /> : <MenuIcon className="size-5!" />}</Button>
        </div>
      </div>
      <nav id="mobile-nav" aria-label="منوی موبایل" className={cn("border-t bg-white lg:hidden", !open && "hidden")}>
        <ul className="wrap py-2">
          {LINKS.map(([href, label]) => <li key={href} className="border-b last:border-0"><Link href={href} className="flex min-h-12 items-center font-medium text-navy">{label}</Link></li>)}
        </ul>
        <div className="wrap grid grid-cols-2 gap-2 pb-4 sm:hidden">
          {user ? <Button asChild variant="navy" className="col-span-2"><Link href={homeFor(user)}>ورود به پنل</Link></Button> : <><Button asChild variant="outline"><Link href="/login">ورود</Link></Button><Button asChild><Link href="/cooperate">درخواست همکاری</Link></Button></>}
        </div>
      </nav>
    </header>
  );
}
