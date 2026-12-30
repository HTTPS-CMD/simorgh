"use client";
import { ChevronDown, CircleUserRound, House, KeyRound, LogOut, type LucideIcon, Menu as MenuIcon, PackageSearch, ReceiptText, ShoppingCart, X, Zap } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FocusHeader } from "@/components/focus-header";
import { Logo } from "@/components/logo";
import { Ticker } from "@/components/motion";
import { SPRING } from "@/components/motion/presets";
import { type NavItem, Notifications, usePanelGate, visibleItems } from "@/components/panel/shell";
import { CartLink, SearchForm } from "@/components/site/header";
import { InstallPrompt } from "@/components/install";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSkeleton } from "@/components/ui/display";
import { Menu, MenuItem, Sheet } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { toFa } from "@/lib/format";
import { useSession, useSettings, useSignOut } from "@/lib/session";
import { useCart, useIsApproved } from "../cart";
import { BackToOrders } from "../checkout/pay";
import { usePriceListMenu } from "../price-lists";

const HOME: NavItem = { label: "داشبورد", href: "/portal", need: ["portal.orders"] };
const CATALOG: NavItem = { label: "کاتالوگ", need: ["portal.catalog"], children: [{ label: "انتخاب از روی خودرو", href: "/portal/catalog", need: ["portal.catalog"] }, { label: "همهٔ قطعات", href: "/portal/products", need: ["portal.catalog"] }] };
const QUICK: NavItem = { label: "سفارش سریع", href: "/portal/quick-order", need: ["portal.orders"] };
const ORDERS: NavItem = { label: "سفارش‌ها", href: "/portal/orders", need: ["portal.orders"] };
const MONEY: NavItem = { label: "مالی", children: [
  { label: "داشبورد مالی", href: "/portal/finance", need: ["portal.finance"] }, { label: "پرداخت‌ها", href: "/portal/payments", need: ["portal.payments"] }, { label: "فاکتورها", href: "/portal/invoices", need: ["portal.payments"] },
  { label: "چک‌ها", href: "/portal/checks", need: ["portal.finance"] }, { label: "درخواست اعتبار", href: "/portal/credit", need: ["portal.finance"] },
] };
const OFFERS: NavItem = { label: "جشنواره‌ها", href: "/portal/campaigns", need: ["portal.catalog"] };
/** A cash customer has no credit, checks or account pages; the permissions of the role leave those out. */
const items = (lists: NavItem) => [HOME, CATALOG, lists, QUICK, ORDERS, MONEY, OFFERS];

const under = (path: string, href: string) => path === href || (href !== "/portal" && path.startsWith(`${href}/`));
const active = (path: string, item: NavItem) => (item.children ?? [{ href: item.href! }]).some((c) => under(path, c.href));

function TopNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const row = (on: boolean) => cn("relative flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm transition-colors", on ? "font-bold text-white" : "text-side-soft hover:text-white");
  const mark = <motion.span layoutId="portal-nav" transition={SPRING.soft} className="absolute inset-0 rounded-xl bg-side-on" aria-hidden />;
  return (
    <nav aria-label="منوی پنل" className="hidden lg:block">
      <ul className="flex items-center gap-1">
        {items.map((item) => {
          const on = active(path, item);
          return (
            <li key={item.label}>
              {item.children ? (
                <Menu trigger={<button type="button" className={row(on)}>{on && mark}<span className="relative">{item.label}</span><ChevronDown className="relative size-4 opacity-70" aria-hidden /></button>}>
                  {item.children.map((c) => <MenuItem key={c.href} asChild><Link href={c.href} aria-current={under(path, c.href) ? "page" : undefined} className={under(path, c.href) ? "font-bold text-title" : undefined}>{c.label}</Link></MenuItem>)}
                </Menu>
              ) : <Link href={item.href!} aria-current={on ? "page" : undefined} className={row(on)}>{on && mark}<span className="relative">{item.label}</span></Link>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function BottomNav({ onMore }: { onMore: () => void }) {
  const path = usePathname(), count = useCart(useIsApproved()).data?.lines.length ?? 0;
  const items: [string, string, LucideIcon][] = [["/portal", "خانه", House], ["/portal/catalog", "کاتالوگ", PackageSearch], ["/portal/cart", "سبد", ShoppingCart], ["/portal/orders", "سفارش‌ها", ReceiptText]];
  const cell = "relative flex h-15 w-full flex-col items-center justify-center gap-0.5 text-[0.7rem]";
  return (
    <nav aria-label="دسترسی سریع" className="no-print fixed inset-x-0 bottom-0 z-40 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_color-mix(in_srgb,var(--color-navy)_8%,transparent),0_-12px_32px_-20px_color-mix(in_srgb,var(--color-navy)_40%,transparent)] backdrop-blur-md lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {items.map(([href, label, Icon]) => {
          const on = under(path, href) || (href === "/portal/catalog" && under(path, "/portal/products"));
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined} className={cn(cell, on ? "font-bold text-title" : "text-muted")}>
                {on && <motion.span layoutId="bottom-nav" transition={SPRING.soft} className="absolute inset-x-4 top-0 h-0.75 rounded-b-full bg-orange" aria-hidden />}
                <span className="relative"><Icon className="size-5.5" strokeWidth={on ? 2.1 : 1.7} aria-hidden />{href === "/portal/cart" && count > 0 && <span className="nums absolute -end-3 -top-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-orange px-1 text-[0.65rem] font-bold text-on-orange"><Ticker value={toFa(count)} /></span>}</span>
                {label}
              </Link>
            </li>
          );
        })}
        <li><button type="button" onClick={onMore} className={cn(cell, "text-muted")}><MenuIcon className="size-5.5" strokeWidth={1.7} aria-hidden />بیشتر</button></li>
      </ul>
    </nav>
  );
}

export function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user, error, refetch } = usePanelGate("customer"), { can } = useSession();
  const approved = useIsApproved(), settings = useSettings(), signOut = useSignOut();
  const path = usePathname(), router = useRouter();
  const lists = usePriceListMenu("/portal", ["portal.catalog"]);
  const [drawer, setDrawer] = useState<string | null>(null);
  const open = approved || !user || ["/portal/registration", "/portal/profile"].includes(path);
  useEffect(() => { if (!open) router.replace("/portal/registration"); }, [open, router]);

  if (error) return <div className="grid min-h-dvh place-items-center"><ErrorState error={error} retry={refetch} /></div>;
  if (!user) return <div className="wrap py-10"><PageSkeleton /></div>;
  const name = settings?.["company.name"] ?? "ایرانیان پارت سیمرغ";
  // Paying is one job: no menus, only the way back to the orders.
  if (path.startsWith("/portal/pay/")) return (
    <div className="flex min-h-dvh flex-col">
      <FocusHeader name={name} logo={settings?.["company.logo"]} className="pt-14 sm:pt-10"><BackToOrders /></FocusHeader>
      <main id="main" className="wrap max-w-5xl! flex-1 pb-12">{open && children}</main>
    </div>
  );
  const menu = visibleItems(approved ? items(lists) : [{ label: "وضعیت ثبت‌نام", href: "/portal/registration" }], can);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">رفتن به محتوای صفحه</a>
      <motion.header layoutRoot className="no-print sticky top-0 z-40 area-side">
        <div className="wrap flex h-16 items-center gap-3 lg:h-18">
          <Link href={approved ? "/portal" : "/portal/registration"} className="min-w-0 shrink-0 lg:me-3"><Logo name={name} src={settings?.["company.logo"]} light /></Link>
          <TopNav items={menu} />
          <div className="ms-auto flex items-center gap-1">
            {approved && <SearchForm target="/portal/products" className="me-2 hidden w-60 2xl:block" />}
            {approved && <Button asChild variant="onDark" size="icon" className="size-11 border-0 lg:hidden"><Link href="/portal/quick-order" aria-label="سفارش سریع"><Zap className="size-5!" /></Link></Button>}
            <Notifications onDark />
            {approved && <span className="hidden lg:block"><CartLink onDark /></span>}
            <Menu trigger={<Button variant="onDark" className="h-11 border-0 px-2" aria-label="حساب کاربری"><CircleUserRound className="size-6!" strokeWidth={1.5} /><span className="hidden max-w-40 truncate xl:block">{user.customer?.business_name || user.full_name}</span><ChevronDown className="hidden xl:block" /></Button>}>
              <div className="border-b px-3 pt-1.5 pb-2.5"><p className="font-bold text-title">{user.customer?.business_name || user.full_name}</p><p className="text-xs text-muted">{user.role_name}</p></div>
              <MenuItem asChild><Link href="/portal/profile"><KeyRound />حساب و رمز عبور</Link></MenuItem>
              <MenuItem asChild><Link href="/"><House />سایت شرکت</Link></MenuItem>
              <MenuItem onSelect={signOut} danger><LogOut />خروج</MenuItem>
            </Menu>
          </div>
        </div>
      </motion.header>
      <Sheet open={drawer === path} onOpenChange={(o) => setDrawer(o ? path : null)} title="منوی پنل">
        <div className="flex h-16 items-center justify-between border-b border-white/12 px-5"><Logo name={name} src={settings?.["company.logo"]} light /><button type="button" aria-label="بستن منو" onClick={() => setDrawer(null)} className="grid size-11 place-items-center"><X className="size-5" /></button></div>
        <nav aria-label="همهٔ بخش‌ها" className="flex-1 overflow-y-auto p-3">
          {menu.map((item) => (
            <div key={item.label} className="py-1">{item.children && <p className="px-4 pt-3 pb-1 text-xs text-side-soft">{item.label}</p>}
              {(item.children ?? [{ label: item.label, href: item.href! }]).map((c) => <Link key={c.href} href={c.href} aria-current={under(path, c.href) ? "page" : undefined} className={cn("flex min-h-12 items-center rounded-xl px-4", under(path, c.href) ? "bg-side-on font-bold" : "text-side-soft")}>{c.label}</Link>)}</div>
          ))}
        </nav>
      </Sheet>
      <main id="main" className={cn("wrap flex-1 py-6 sm:py-8", approved && "pb-24 lg:pb-12")}>{open && children}</main>
      <InstallPrompt />
      {approved && <BottomNav onMore={() => setDrawer(path)} />}
    </div>
  );
}
