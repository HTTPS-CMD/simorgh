import "server-only";
import { connection } from "next/server";
import type { Theme } from "../theme";
import type { HomeContent, PublicSettings } from "./types";

export const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8100";

/** The call stays inside the private network; the header keeps Django from redirecting it to HTTPS. */
export const INTERNAL = { Accept: "application/json", "X-Forwarded-Proto": "https" };
/** Every cached public answer carries this tag; the "clear cache" button in the panel empties it. */
export const PUBLIC_TAG = "public";

/** Public data for Server Components, cached for a minute. Returns null when missing or when the backend is unreachable. */
export async function publicApi<T>(path: string, params?: Record<string, string | undefined>, revalidate = 60): Promise<T | null> {
  await connection();
  const query = new URLSearchParams(Object.entries(params ?? {}).filter((e): e is [string, string] => Boolean(e[1])));
  try {
    const response = await fetch(`${BACKEND}/api/public/${path}${query.size ? `?${query}` : ""}`, { next: { revalidate, tags: [PUBLIC_TAG] }, headers: INTERNAL });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getSettings = async (): Promise<PublicSettings> =>
  (await publicApi<PublicSettings>("settings/")) ?? {
    "company.name": "ایرانیان پارت سیمرغ", "company.legal_name": "", "company.phone": "", "company.mobile": "", "company.email": "", "company.address": "",
    "company.working_hours": "", "company.about": "", "company.logo": null, "distribution.provinces": [], "money.display_unit": "toman",
  };

/** The colours chosen in the panel; empty means the original ones. */
export const getTheme = async () => (await publicApi<Theme>("theme/")) ?? {};

/** Shown only while no banner is active, so the page never starts empty. */
const FIRST_BANNER: HomeContent["hero"][number] = {
  id: 0, title: "قطعهٔ درست،", highlight: "برای همان خودرو", subtitle: "خودروساز و مدل را انتخاب کنید و فقط قطعه‌های سازگار با همان خودرو را ببینید.",
  button_label: "انتخاب خودرو", link: "/catalog", image: "/images/racks.jpg", mobile_image: null, image_only: false, theme: "blue", art: "disc",
};
export async function getHome(): Promise<HomeContent> {
  const home = (await publicApi<HomeContent>("home/")) ?? { hero: [], promo: [], notices: [], slide_seconds: 7, notice_seconds: 40 };
  return home.hero.length ? home : { ...home, hero: [FIRST_BANNER] };
}
