"use client";
import { Copy, Download, EllipsisVertical, MonitorSmartphone, Share, SquarePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { type Device, device, install, putOff, shouldOffer, useInstallOffer } from "@/lib/install";
import { useSettings } from "@/lib/session";
import { Button } from "./ui/button";
import { Tabs } from "./ui/display";
import { Dialog } from "./ui/overlay";

/** Only in the built site: during development it would get in the way of reloading. */
export function ServiceWorker() {
  useEffect(() => { if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => null); }, []);
  return null;
}

const key = (Icon: typeof Share) => <span className="mx-1 inline-grid size-7 place-items-center rounded-lg bg-page align-middle text-title"><Icon className="size-4" aria-hidden /></span>;
const menu = (en: string) => <bdi dir="ltr" className="font-bold text-title">{en}</bdi>;
const IOS = [
  <>دکمهٔ اشتراک‌گذاری {key(Share)} سافاری را بزنید. اگر آن را نمی‌بینید، اول دکمهٔ سه‌نقطهٔ کنار نشانی را بزنید.</>,
  <>فهرست را بالا بکشید و {menu("Add to Home Screen")} {key(SquarePlus)} را انتخاب کنید.</>,
  <>بالای صفحه {menu("Add")} را بزنید. آیکن سیمرغ روی صفحهٔ گوشی می‌آید.</>,
];
const ANDROID = [
  <>منوی سه‌نقطهٔ کروم {key(EllipsisVertical)} را بزنید.</>,
  <><strong className="text-title">افزودن به صفحهٔ اصلی</strong> ({menu("Add to Home screen")}) و بعد <strong className="text-title">نصب</strong> ({menu("Install")}) را انتخاب کنید.</>,
  <>آیکن سیمرغ روی صفحهٔ گوشی می‌آید و سایت مثل یک برنامه باز می‌شود.</>,
];
const List = ({ items }: { items: React.ReactNode[] }) => (
  <ol className="grid gap-3">{items.map((x, i) => <li key={i} className="flex gap-3 leading-8"><span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-orange text-sm font-bold text-on-orange">{(i + 1).toLocaleString("fa-IR")}</span><span>{x}</span></li>)}</ol>
);
function CopyLink() {
  const copy = () => navigator.clipboard.writeText(`${location.origin}/login`).then(() => toast.success("نشانی کپی شد."), () => toast.error("کپی نشد. نشانی را از بالای مرورگر بردارید."));
  return <Button variant="outline" className="mt-4 w-full" onClick={copy}><Copy />کپی نشانی سایت</Button>;
}

/** Steps for one device. */
function Steps({ on, onDone }: { on: Device; onDone?: () => void }) {
  const offered = useInstallOffer();
  if (offered) return (
    <>
      <p className="leading-8">با یک لمس نصب می‌شود. فضای زیادی نمی‌گیرد و به مارکت هم نیاز ندارد.</p>
      <Button size="lg" className="mt-4 w-full" onClick={async () => { if (await install()) { toast.success("نصب شد. از این به بعد از آیکن سیمرغ روی صفحهٔ گوشی وارد شوید."); onDone?.(); } }}><Download />نصب وب‌اپلیکیشن</Button>
    </>
  );
  if (on === "ios-safari") return <><List items={IOS} /><p className="mt-4 text-sm text-muted">بار اول که برنامه را باز می‌کنید، شاید لازم باشد دوباره وارد شوید.</p></>;
  if (on === "android-chrome") return <List items={ANDROID} />;
  if (on === "desktop") return <p className="flex gap-3 leading-8"><MonitorSmartphone className="mt-1 size-6 shrink-0 text-title" aria-hidden /><span>این نسخه برای گوشی است. همین سایت را در آیفون با سافاری یا در اندروید با کروم باز کنید تا راهنمای نصب را ببینید.</span></p>;
  const browser = on === "ios-other" ? "سافاری" : "گوگل کروم";
  return <><p className="leading-8">برای نصب، سایت را در <strong className="text-title">{browser}</strong> باز کنید. نشانی را کپی کنید، در {browser} بچسبانید و وارد شوید تا مراحل نصب را ببینید.</p><CopyLink /></>;
}

/** The small window after sign-in. `asked` limits it to people who pressed the app button on the home page. */
export function InstallPrompt({ asked = false }: { asked?: boolean }) {
  const [open, setOpen] = useState(() => shouldOffer(asked));
  const name = useSettings()?.["company.name"] ?? "سیمرغ";
  if (!open) return null;
  const close = () => { putOff(); setOpen(false); };
  return (
    <Dialog open light onOpenChange={close} title="وب‌اپلیکیشن را نصب کنید" description="سفارش و حساب شما، یک لمس فاصله روی صفحهٔ گوشی" size="sm" footer={<Button variant="ghost" className="w-full" onClick={close}>بعداً</Button>}>
      <div className="mb-5 flex items-center gap-4"><img src="/app-icon/192" alt="" width={64} height={64} className="size-16 rounded-2xl shadow-card" /><p className="font-bold text-title">{name}</p></div>
      <Steps on={device()} onDone={close} />
    </Dialog>
  );
}

/** The same steps for anyone who wants to read them first, for either phone. */
export function InstallGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<"ios" | "android">(() => (typeof navigator !== "undefined" && /Android/.test(navigator.userAgent) ? "android" : "ios"));
  return (
    <Dialog open={open} light onOpenChange={onClose} title="راهنمای نصب" description="نصب از خود مرورگر انجام می‌شود و به مارکت نیاز ندارد." size="sm">
      <Tabs value={tab} onChange={setTab} items={[{ value: "ios", label: "آیفون، با سافاری" }, { value: "android", label: "اندروید، با کروم" }]} />
      <div className="mt-5"><List items={tab === "ios" ? IOS : ANDROID} /></div>
    </Dialog>
  );
}
