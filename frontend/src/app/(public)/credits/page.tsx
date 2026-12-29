import type { Metadata } from "next";
import { PageTitle } from "@/components/site/page-title";

export const metadata: Metadata = { title: "منبع عکس‌ها و نقشه", robots: { index: false } };
const ROWS = [
  ["انبار قفسه‌بندی", "Axisadman", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Modern_warehouse_with_pallet_rack_storage_system.jpg"],
  ["کمک‌فنر در دست تعمیرکار", "Shixart1985", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Close-up_of_a_car_mechanic_holding_a_shock_absorber.jpg"],
  ["دیسک ترمز", "Envy fstop", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Disc_brakes.jpg"],
  ["پژو ۲۰۶", "Cutlass", "CC0", "https://commons.wikimedia.org/wiki/File:2004_Peugeot_206_in_Onyx_Black,_front_left,_06-08-2025.jpg"],
  ["پژو پارس", "قندون", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Peugeot_Pars_01_17-6-2023.jpg"],
  ["سمند", "Meysam", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Samand_LX_311.jpg"],
  ["دنا", "قندون", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:IKCO_Dena_Plus_01_2026-11-21.jpg"],
  ["تارا", "قندون", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:IKCO_Tara_2026-11-12.jpg"],
  ["پراید", "قندون", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Saipa_132_2024-05-04.jpg"],
  ["تیبا", "Pal Negyesi", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:SAIPA_Tiba.jpg"],
  ["کوییک", "قندون", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Saipa_Quik_001.jpg"],
  ["شاهین", "قندون", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Saipa_Shahin_01_2023-07-03.jpg"],
  ["تندر ۹۰", "قندون", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Renault_Tondar_90_01_2026-12-05.jpg"],
  ["ساندرو", "Retired electrician", "CC0", "https://commons.wikimedia.org/wiki/File:Moscow,_Renault_Sandero_Stepway,_Aug_2025_01.jpg"],
  ["آریزو ۵", "Navigator84", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Chery_Arrizo_5_China_2016-04-19.jpg"],
  ["تیگو ۷", "Navigator84", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Chery_Tiggo_7_01_China_2017-03-30.jpg"],
  ["نشان ایران‌خودرو", "292Jacob", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Iran_Khodro_symbol.svg"],
  ["نشان سایپا", "Javad rahmani 1980", "Public domain", "https://commons.wikimedia.org/wiki/File:SAIPA-wiki.png"],
  ["مرز استان‌ها", "Natural Earth", "Public domain", "https://www.naturalearthdata.com/"],
];
export default function CreditsPage() {
  return <><PageTitle title="منبع عکس‌ها و نقشه">عکس‌ها با مجوز آزاد استفاده و برش داده شده‌اند (در بعضی، پلاک خودرو محو شده است) و تصویر انبار یا کارکنان این شرکت نیستند.</PageTitle><ul className="wrap grid gap-x-10 py-10 md:grid-cols-2">{ROWS.map(([t, a, l, u]) => <li key={u} className="border-b py-4 last:border-0"><a href={u} rel="noreferrer" className="font-medium text-title hover:underline">{t}</a><span className="block text-sm text-muted"><bdi>{a}</bdi>، <bdi>{l}</bdi></span></li>)}</ul></>;
}
