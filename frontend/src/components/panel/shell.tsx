"use client";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronDown, CircleUserRound, KeyRound, LogOut, type LucideIcon, Menu as MenuIcon, PanelRightClose, PanelRightOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api/client";
import type { Page, Schema } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime, toFa } from "@/lib/format";
import { MENU_KEY } from "@/lib/menu";
import { useAction } from "@/lib/mutate";
import { useSession, useSettings, useSignOut } from "@/lib/session";
import { Mark } from "../brand";
import { ClearCacheButton } from "@/features/admin/clear-cache";
import { Logo } from "../logo";
import { InstallPrompt } from "@/components/install";
import { Button } from "../ui/button";
import { Empty, ErrorState, PageSkeleton } from "../ui/display";
import { Menu, MenuItem, Popover, Sheet } from "../ui/overlay";

export type NavItem = { label: string; href?: string; icon?: LucideIcon; need?: string[]; badge?: number; /** Starts a new group, with a line above. */ group?: boolean; children?: { label: string; href: string; need?: string[]; badge?: number }[] };

function matches(href: string, path: string, all: string[]) {
  const base = href.split("?")[0];
  if (path === base) return true;
  return path.startsWith(`${base}/`) && !all.some((h) => h !== base && h.startsWith(`${base}/`) && (path === h || path.startsWith(`${h}/`)));
}

const Badge = ({ n }: { n?: number }) => (n ? <span className="nums ms-auto rounded-md bg-orange px-1.5 text-xs font-bold text-on-orange">{toFa(n)}</span> : null);
const ROW = "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-start text-sm text-side-soft transition-colors duration-150 hover:bg-side-on hover:text-white";
const ON = "bg-side-on font-bold text-white shadow-[inset_-3px_0_0_var(--color-orange)]";

/** One list for the wide menu, the narrow one with flyouts and the drawer of phones. */
function Nav({ items, mini }: { items: NavItem[]; mini?: boolean }) {
  const path = usePathname();
  const all = items.flatMap((i) => [i.href, ...(i.children ?? []).map((c) => c.href)]).filter(Boolean).map((h) => h!.split("?")[0]);
  const isOn = (href: string) => (href === "/admin" ? path === href : matches(href, path, all));
  // Accordion: one section at a time, and the section of the open page until another one is chosen.
  const [chosen, setChosen] = useState<{ at: string; label: string | null } | null>(null);
  const [fly, setFly] = useState<{ label: string; top: number } | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  const show = (label: string, node: HTMLElement, rows: number) => { clearTimeout(closing.current); setFly({ label, top: Math.max(8, Math.min(node.getBoundingClientRect().top, window.innerHeight - 64 - rows * 40)) }); };
  const hide = () => { clearTimeout(closing.current); closing.current = setTimeout(() => setFly(null), 160); };
  useEffect(() => () => clearTimeout(closing.current), []);
  const link = (c: { label: string; href: string; badge?: number }) => <li key={c.href}><Link href={c.href} aria-current={isOn(c.href) ? "page" : undefined} onClick={() => setFly(null)} className={cn(ROW, "min-h-9", isOn(c.href) && ON)}>{c.label}<Badge n={c.badge} /></Link></li>;
  return (
    <nav aria-label="منوی پنل" className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-color:color-mix(in_srgb,var(--color-white)_30%,transparent)_transparent] [scrollbar-width:thin]" onScroll={() => setFly(null)}>
      <ul className="grid gap-0.5">
        {items.map((item, index) => {
          const Icon = item.icon, inside = item.children?.some((c) => isOn(c.href)) ?? false, on = item.children ? inside : isOn(item.href!);
          const open = chosen?.at === path ? chosen.label === item.label : inside, place = `${id}-${index}`;
          const icon = Icon && <Icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden />, apart = item.group && index > 0 && "mt-2 border-t border-white/12 pt-2";
          if (mini) {
            const shown = fly?.label === item.label, reveal = (e: React.SyntheticEvent<HTMLElement>) => show(item.label, e.currentTarget, item.children?.length ?? 0);
            return (
              <li key={item.label} className={cn(apart)} onMouseEnter={reveal} onMouseLeave={hide} onFocus={reveal} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) hide(); }} onKeyDown={(e) => { if (e.key === "Escape") setFly(null); }}>
                <Link href={item.href ?? item.children![0].href} aria-label={item.badge ? `${item.label}، ${toFa(item.badge)} مورد` : item.label} aria-current={on ? "page" : undefined} aria-expanded={item.children ? shown : undefined} aria-controls={item.children && shown ? place : undefined} className={cn(ROW, "relative min-h-11 justify-center px-0", on && ON)}>{icon}{Boolean(item.badge) && <span className="absolute end-2.5 top-2 size-2 rounded-full bg-orange" aria-hidden />}</Link>
                {shown && (
                  <div id={place} style={{ top: fly.top }} className="fixed start-[4.25rem] z-50 min-w-52 animate-fade rounded-e-lg rounded-s-md area-side py-1.5 shadow-float ring-1 ring-white/12">
                    <p className="px-4 py-1.5 text-sm font-bold text-white">{item.label}</p>
                    {item.children && <ul className="grid gap-0.5 border-t border-white/12 px-2 pt-1.5">{item.children.map(link)}</ul>}
                  </div>
                )}
              </li>
            );
          }
          if (!item.children) return <li key={item.label} className={cn(apart)}><Link href={item.href!} aria-current={on ? "page" : undefined} className={cn(ROW, on && ON)}>{icon}{item.label}<Badge n={item.badge} /></Link></li>;
          return (
            <li key={item.label} className={cn(apart)}>
              <button type="button" className={cn(ROW, inside && "font-bold text-white")} aria-expanded={open} aria-controls={place} onClick={() => setChosen({ at: path, label: open ? null : item.label })}>{icon}{item.label}{!open && <Badge n={item.badge} />}<ChevronDown className={cn("size-4 opacity-60 transition-transform duration-200", !(item.badge && !open) && "ms-auto", open && "rotate-180")} aria-hidden /></button>
              <ul id={place} hidden={!open} className={cn("my-1 ms-5 gap-0.5 border-s border-white/15 ps-2", open && "grid", open && chosen?.at === path && "animate-in")}>{item.children.map(link)}</ul>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The narrow menu is remembered for each person on this device. MENU_SCRIPT puts the last choice on the page before the first paint, so the loading picture already has the right width. */
const readMenu = (): Record<string, boolean | string> => { try { return JSON.parse(localStorage.getItem(MENU_KEY) ?? "{}"); } catch { return {}; } };
function useMini(user?: number) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const saved = useSyncExternalStore(noSubscription, () => (user === undefined ? false : Boolean(readMenu()[user])), () => false);
  const mini = picked ?? saved;
  const set = (next: boolean) => { setPicked(next); try { localStorage.setItem(MENU_KEY, JSON.stringify({ ...readMenu(), [user!]: next, last: String(user) })); } catch { /* private mode: kept for this visit only */ } };
  return [mini, set] as const;
}
const noSubscription = () => () => {};

/** Holds the places of the menu and the bar while the session is being read. */
const ShellSkeleton = () => (
  <div className="flex min-h-dvh" aria-busy="true">
    <div className="hidden h-dvh w-66 shrink-0 area-side in-data-mini:w-18 lg:block" />
    <div className="min-w-0 flex-1"><div className="h-16 border-b bg-card" /><div className="mx-auto max-w-[100rem] p-4 sm:p-6 lg:p-8"><PageSkeleton /></div></div>
  </div>
);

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
  const [mini, setMini] = useMini(user?.id);

  if (error) return <div className="grid min-h-dvh place-items-center"><ErrorState error={error} retry={refetch} /></div>;
  if (!user) return <ShellSkeleton />;
  const allowed = visibleItems(items, can);
  const name = settings?.["company.name"] ?? "ایرانیان پارت سیمرغ";
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">رفتن به محتوای صفحه</a>
      <aside className={cn("no-print sticky top-0 z-40 hidden h-dvh shrink-0 flex-col area-side lg:flex", mini ? "w-18" : "w-66")}>
        <Link href={home} aria-label="داشبورد" className={cn("flex h-16 shrink-0 items-center border-b border-white/12 text-white", mini ? "justify-center" : "px-5")}>{mini ? <Mark className="size-9" /> : <Logo name={name} src={settings?.["company.logo"]} light />}</Link>
        <Nav items={allowed} mini={mini} />
        <button type="button" onClick={() => setMini(!mini)} aria-label={mini ? "باز کردن فهرست" : undefined} title={mini ? "باز کردن فهرست" : undefined} aria-pressed={mini} className="flex h-12 shrink-0 items-center justify-center gap-2 border-t border-white/12 text-sm text-side-soft transition-colors hover:bg-side-on hover:text-white">{mini ? <PanelRightOpen className="size-4.5" aria-hidden /> : <><PanelRightClose className="size-4.5" aria-hidden />جمع کردن فهرست</>}</button>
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
