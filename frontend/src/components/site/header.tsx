"use client";
import { CircleUserRound, Menu as MenuIcon, Search, ShoppingCart, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useCart, useIsApproved } from "@/features/cart";
import { cn } from "@/lib/cn";
import { toEn, toFa } from "@/lib/format";
import { homeFor, useSession } from "@/lib/session";
import { Logo } from "../logo";
import { Swap, Ticker } from "../motion";
import { SPRING } from "../motion/presets";
import { Button } from "../ui/button";

const LINKS = [["/catalog", "کاتالوگ خودروها"], ["/products", "همهٔ قطعات"], ["/brands", "برندها"], ["/about", "دربارهٔ ما"], ["/contact", "تماس"]] as const;

export function SearchForm({ target, label = "جستجو در سایت", className, autoFocus, onDone }: { target: string; label?: string; className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  return (
    <form role="search" aria-label={label} className={cn("relative", className)} action={target} onSubmit={(e) => { e.preventDefault(); const text = toEn(String(new FormData(e.currentTarget).get("search") ?? "")).trim(); router.push(text ? `${target}?search=${encodeURIComponent(text)}` : target); onDone?.(); }}>
      <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted" aria-hidden />
      <input name="search" type="search" autoFocus={autoFocus} aria-label="جستجوی قطعه" placeholder="کد یا نام قطعه" className="h-11 w-full rounded-xl bg-page ps-10 pe-3 text-sm text-page-ink transition-[background-color,box-shadow] outline-none placeholder:text-muted focus:shadow-[0_0_0_2px_var(--color-orange)]" />
    </form>
  );
}

export function CartLink({ onDark }: { onDark?: boolean }) {
  const count = useCart(useIsApproved()).data?.lines.length ?? 0;
  return (
    <Button asChild variant={onDark ? "onDark" : "ghost"} size="icon" className={cn("relative size-11", onDark && "border-0")}>
      <Link href="/portal/cart" aria-label={count ? `سبد خرید، ${toFa(count)} کالا` : "سبد خرید"}><ShoppingCart className="size-5!" />
        {count > 0 && <span className="nums absolute end-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-orange px-1 text-[0.7rem] font-bold text-on-orange"><Ticker value={toFa(count)} /></span>}</Link>
    </Button>
  );
}

export function SiteHeader({ name, logo }: { name: string; logo: string | null }) {
  const path = usePathname();
  const [panel, setPanel] = useState<{ at: string; what: "menu" | "search" } | null>(null);
  // A panel belongs to the page it was opened on, so moving on closes it.
  const open = panel?.at === path ? panel.what : null;
  const toggle = (what: "menu" | "search") => setPanel(open === what ? null : { at: path, what });
  const { user, isPending } = useSession(), approved = useIsApproved();
  const on = (href: string) => path === href || path.startsWith(`${href}/`);
  return (
    <motion.header layoutRoot style={{ viewTransitionName: "site-header" }} className="no-print sticky top-0 z-40 area-header shadow-[0_1px_0_color-mix(in_srgb,var(--color-navy)_7%,transparent)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-4 focus:py-2 focus:text-white">رفتن به محتوای صفحه</a>
      <div className="wrap flex h-16 items-center gap-3 lg:h-18 lg:gap-6">
        <Link href="/" className="shrink-0"><Logo name={name} src={logo} /></Link>
        <nav aria-label="منوی اصلی" className="hidden lg:block">
          <ul className="flex">
            {LINKS.map(([href, label]) => (
              <li key={href}><Link href={href} aria-current={on(href) ? "page" : undefined} className={cn("relative flex h-11 items-center rounded-xl px-3 text-sm transition-colors hover:text-title xl:px-4", on(href) ? "font-bold text-title" : "font-medium text-ink")}>
                {on(href) && <motion.span layoutId="site-nav" transition={SPRING.soft} className="absolute inset-0 rounded-xl bg-title/6" aria-hidden />}<span className="relative">{label}</span></Link></li>
            ))}
          </ul>
        </nav>
        <SearchForm target="/products" className="ms-auto hidden w-full max-w-72 xl:block" />
        <div className="ms-auto flex items-center gap-1 xl:ms-0">
          <Button variant="ghost" size="icon" className="size-11 xl:hidden" aria-label="جستجوی قطعه" aria-expanded={open === "search"} onClick={() => toggle("search")}><Search className="size-5!" /></Button>
          {approved && <CartLink />}
          {/* Shows the account only after the server has confirmed the session. */}
          <Swap state={user ? "user" : isPending ? "wait" : "guest"} className="hidden sm:block">
            {user ? <Button asChild variant="navy"><Link href={homeFor(user)}><CircleUserRound />{user.kind === "staff" ? "پنل مدیریت" : "پنل من"}</Link></Button>
              : isPending ? <span className="block h-11 w-24" />
                : <span className="flex gap-1.5"><Button asChild variant="ghost" className="px-4"><Link href="/login">ورود</Link></Button><Button asChild className="px-4"><Link href="/cooperate">درخواست همکاری</Link></Button></span>}
          </Swap>
          <Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-expanded={open === "menu"} aria-controls="mobile-nav" aria-label={open === "menu" ? "بستن منو" : "باز کردن منو"} onClick={() => toggle("menu")}>{open === "menu" ? <X className="size-5!" /> : <MenuIcon className="size-5!" />}</Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key={open} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING.soft} className="absolute inset-x-0 top-full overflow-hidden bg-header shadow-float xl:hidden">
            {open === "search" ? <div className="wrap py-4"><SearchForm target="/products" autoFocus onDone={() => setPanel(null)} /></div> : (
              <nav id="mobile-nav" aria-label="منوی موبایل" className="wrap max-h-[calc(100dvh-4rem)] overflow-y-auto pt-2 pb-5 lg:hidden">
                <ul>{LINKS.map(([href, label]) => <li key={href}><Link href={href} aria-current={on(href) ? "page" : undefined} className={cn("flex min-h-13 items-center rounded-xl px-4 font-bold text-title", on(href) && "bg-title/6")}>{label}</Link></li>)}</ul>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
                  {user ? <Button asChild variant="navy" size="lg" className="col-span-2"><Link href={homeFor(user)}>{user.kind === "staff" ? "پنل مدیریت" : "پنل من"}</Link></Button> : <><Button asChild variant="outline" size="lg" className="bg-transparent"><Link href="/login">ورود</Link></Button><Button asChild size="lg" className="px-2"><Link href="/cooperate">درخواست همکاری</Link></Button></>}
                </div>
              </nav>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
