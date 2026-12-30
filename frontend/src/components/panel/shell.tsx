"use client";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronDown, CircleUserRound, KeyRound, LogOut, type LucideIcon, Menu as MenuIcon, PanelRightClose, PanelRightOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { Page, Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime, toFa } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useSession, useSettings, useSignOut } from "@/lib/session";
import { Mark } from "../brand";
import { ClearCacheButton } from "@/features/admin/clear-cache";
import { Logo } from "../logo";
import { InstallPrompt } from "@/components/install";
import { Button } from "../ui/button";
import { Empty, ErrorState, PageSkeleton } from "../ui/display";
import { Menu, MenuItem, Popover, Sheet } from "../ui/overlay";

export type NavItem = { label: string; href?: string; icon?: LucideIcon; need?: string[]; badge?: number; children?: { label: string; href: string; need?: string[]; badge?: number }[] };

function matches(href: string, path: string, all: string[]) {
  const base = href.split("?")[0];
  if (path === base) return true;
  return path.startsWith(`${base}/`) && !all.some((h) => h !== base && h.startsWith(`${base}/`) && (path === h || path.startsWith(`${h}/`)));
}

function Nav({ items, mini }: { items: NavItem[]; mini?: boolean }) {
  const path = usePathname();
  const all = items.flatMap((i) => [i.href, ...(i.children ?? []).map((c) => c.href)]).filter(Boolean).map((h) => h!.split("?")[0]);
  const roots = ["/admin", "/portal"];
  const isOn = (href: string) => (roots.includes(href) ? path === href : matches(href, path, all));
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const row = "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-white/80 transition-colors hover:bg-white/8 hover:text-white";
  return (
    <nav aria-label="منوی پنل" className="flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]">
      <ul className="grid gap-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const inside = item.children?.some((c) => isOn(c.href)) ?? false;
          const open = toggled[item.label] ?? inside;
          const icon = Icon && <Icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden />;
          const badge = (n?: number) => (n ? <span className="nums ms-auto rounded bg-orange px-1.5 text-xs font-bold text-on-orange">{toFa(n)}</span> : null);
          if (!item.children || mini) {
            const href = item.href ?? item.children![0].href, on = item.children ? inside : isOn(href);
            return <li key={item.label}><Link href={href} title={mini ? item.label : undefined} aria-current={on ? "page" : undefined} className={cn(row, mini && "justify-center px-0", on && "bg-white/12 font-bold text-white shadow-[inset_-3px_0_0_var(--color-orange)]")}>{icon}<span className={mini ? "sr-only" : ""}>{item.label}</span>{!mini && badge(item.badge)}</Link></li>;
          }
          return (
            <li key={item.label}>
              <button type="button" className={cn(row, inside && "font-bold text-white")} aria-expanded={open} onClick={() => setToggled({ ...toggled, [item.label]: !open })}>{icon}{item.label}{!open && badge(item.badge)}<ChevronDown className={cn("size-4 opacity-60 transition-transform", !(item.badge && !open) && "ms-auto", open && "rotate-180")} aria-hidden /></button>
              {open && <ul className="my-1 ms-5 grid gap-0.5 border-s border-white/15 ps-2">{item.children.map((c) => <li key={c.href}><Link href={c.href} aria-current={isOn(c.href) ? "page" : undefined} className={cn(row, "min-h-9", isOn(c.href) && "bg-white/12 font-bold text-white shadow-[inset_-3px_0_0_var(--color-orange)]")}>{c.label}{badge(c.badge)}</Link></li>)}</ul>}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Notifications({ onDark }: { onDark?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data, error } = useQuery({ queryKey: ["notifications"], queryFn: () => api<Page<Schema["Notification"]> & { unread?: number }>("notifications/", { params: { page_size: 15 } }), refetchInterval: 60_000 });
  const read = useAction((id: number) => api(`notifications/${id}/read/`, { method: "POST" }), { quiet: true });
  const readAll = useAction(() => api("notifications/read-all/", { method: "POST" }));
  const unread = data?.unread ?? data?.results.filter((n) => !n.read_at).length ?? 0;
  return (
    <Popover open={open} onOpenChange={setOpen} className="w-[min(24rem,calc(100vw-1.5rem))]" trigger={<Button variant={onDark ? "onDark" : "ghost"} size="icon" className={cn("relative size-11", onDark && "border-0")} aria-label={unread ? `اعلان‌ها، ${toFa(unread)} خوانده‌نشده` : "اعلان‌ها"}><Bell className="size-5!" />{unread > 0 && <span className="nums absolute start-5 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-orange px-1 text-[10px] font-bold text-on-orange">{toFa(Math.min(unread, 99))}</span>}</Button>}>
      <div className="flex items-center justify-between border-b px-4 py-2.5"><h2 className="text-sm">اعلان‌ها</h2>{unread > 0 && <Button variant="ghost" size="sm" onClick={() => readAll.mutate()}>همه خوانده شد</Button>}</div>
      <ul className="max-h-96 divide-y overflow-y-auto">
        {data?.results.map((n) => <li key={n.id}><button type="button" className={cn("block w-full px-4 py-3 text-start text-sm transition-colors hover:bg-page", !n.read_at && "bg-orange-soft")} onClick={() => { if (!n.read_at) read.mutate(n.id); if (n.link) { setOpen(false); router.push(n.link); } }}><span className="block font-medium text-title">{n.title}</span>{n.body && <span className="mt-0.5 block text-muted">{toFa(n.body)}</span>}<span className="mt-1 block text-xs text-muted">{formatDateTime(n.created_at)}</span></button></li>)}
      </ul>
      {error ? <ErrorState error={error} /> : data?.results.length === 0 && <Empty title="اعلانی ندارید" icon={Bell} />}
    </Popover>
  );
}

/** Lets only the right kind of signed-in person in and sends everyone else where they belong. The API enforces the same rule. */
export function usePanelGate(kind: "staff" | "customer") {
  const { user, isPending, error, refetch } = useSession();
  const path = usePathname();
  const router = useRouter();
  const home = kind === "staff" ? "/admin" : "/portal";
  const wrong = user && user.kind !== kind;
  useEffect(() => {
    if (isPending || error) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (wrong) router.replace(user.kind === "staff" ? "/admin" : "/portal");
    else if (user.must_change_password && !path.endsWith("/profile")) router.replace(`${home}/profile`);
  }, [user, wrong, isPending, error, path, router, home]);
  return { user: wrong ? null : user, error, refetch, home };
}
export const visibleItems = (items: NavItem[], can: (...codes: string[]) => boolean) =>
  items.map((i) => ({ ...i, children: i.children?.filter((c) => !c.need || can(...c.need)) })).filter((i) => (i.children ? i.children.length > 0 : !i.need || can(...i.need)));

export function PanelShell({ items, header, children }: { items: NavItem[]; header?: React.ReactNode; children: React.ReactNode }) {
  const { user, error, refetch, home } = usePanelGate("staff"), { can } = useSession();
  const settings = useSettings();
  const signOut = useSignOut();
  const path = usePathname();
  const [drawer, setDrawer] = useState<string | null>(null);
  const [mini, setMini] = useState(false);

  if (error) return <div className="grid min-h-dvh place-items-center"><ErrorState error={error} retry={refetch} /></div>;
  if (!user) return <div className="mx-auto max-w-5xl p-8"><PageSkeleton /></div>;
  const allowed = visibleItems(items, can);
  const name = settings?.["company.name"] ?? "ایرانیان پارت سیمرغ";
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">رفتن به محتوای صفحه</a>
      <aside className={cn("no-print sticky top-0 hidden h-dvh shrink-0 flex-col area-side lg:flex", mini ? "w-18" : "w-66")}>
        <Link href={home} className="flex h-16 items-center border-b border-white/12 px-5 text-white">{mini ? <Mark className="size-8" /> : <Logo name={name} src={settings?.["company.logo"]} light />}</Link>
        <Nav items={allowed} mini={mini} />
        <button type="button" onClick={() => setMini(!mini)} aria-label={mini ? "باز کردن منو" : "جمع کردن منو"} className="flex h-12 items-center justify-center gap-2 border-t border-white/12 text-sm text-white/70 hover:text-white">{mini ? <PanelRightOpen className="size-4" /> : <><PanelRightClose className="size-4" />جمع کردن منو</>}</button>
      </aside>
      <Sheet open={drawer === path} onOpenChange={(o) => setDrawer(o ? path : null)} title="منوی پنل">
        <div className="flex h-16 items-center justify-between border-b border-white/12 px-5"><Logo name={name} src={settings?.["company.logo"]} light /><button type="button" aria-label="بستن منو" onClick={() => setDrawer(null)} className="grid size-10 place-items-center"><X className="size-5" /></button></div>
        <Nav items={allowed} />
      </Sheet>
      <InstallPrompt asked />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-card px-3 sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="باز کردن منو" onClick={() => setDrawer(path)}><MenuIcon className="size-5!" /></Button>
          <div className="min-w-0 flex-1">{header}</div>
          <ClearCacheButton />
          <Notifications />
          <Menu trigger={<Button variant="ghost" className="px-2" aria-label="حساب کاربری"><CircleUserRound className="size-6!" strokeWidth={1.5} /><span className="hidden text-start leading-tight md:block"><span className="block">{user.customer?.business_name || user.full_name}</span><span className="block text-xs font-normal text-muted">{user.role_name}</span></span><ChevronDown className="hidden md:block" /></Button>}>
            <MenuItem asChild><Link href={`${home}/profile`}><KeyRound />حساب و رمز عبور</Link></MenuItem>
            <MenuItem onSelect={signOut} danger><LogOut />خروج</MenuItem>
          </Menu>
        </header>
        <main id="main" className="mx-auto w-full max-w-[100rem] flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export function Forbidden() {
  return <Empty title="به این بخش دسترسی ندارید">اگر برای کارتان لازم است، از مدیر سیستم بخواهید مجوز آن را به نقش شما اضافه کند.</Empty>;
}
/** Hides a page from people without the permission. The API enforces the same rule. */
export function Guard({ need, children }: { need: string[]; children: React.ReactNode }) {
  const { can } = useSession();
  return can(...need) ? children : <Forbidden />;
}
