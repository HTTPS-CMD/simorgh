import type { Metadata } from "next";
import { PageTitle } from "@/components/site/page-title";

export const metadata: Metadata = { title: "منبع عکس‌ها و نقشه", robots: { index: false } };
const ROWS = [
  ["انبار قفسه‌بندی", "Axisadman", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Modern_warehouse_with_pallet_rack_storage_system.jpg"],
  ["کمک‌فنر در دست تعمیرکار", "Shixart1985", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Close-up_of_a_car_mechanic_holding_a_shock_absorber.jpg"],
  ["دیسک ترمز", "Envy fstop", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Disc_brakes.jpg"],
  ["مرز استان‌ها", "Natural Earth", "Public domain", "https://www.naturalearthdata.com/"],
];
export default function CreditsPage() {
  return <><PageTitle title="منبع عکس‌ها و نقشه">عکس‌ها با مجوز آزاد استفاده و برش داده شده‌اند و تصویر انبار یا کارکنان این شرکت نیستند.</PageTitle><ul className="wrap py-10">{ROWS.map(([t, a, l, u]) => <li key={u} className="border-b py-4"><a href={u} rel="noreferrer" className="font-medium text-navy hover:underline">{t}</a><span className="block text-sm text-muted"><bdi>{a}</bdi>، <bdi>{l}</bdi></span></li>)}</ul></>;
}
