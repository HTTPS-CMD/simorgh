import "server-only";
import { connection } from "next/server";
import type { PublicSettings } from "./types";

const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8100";

/** Public data for Server Components, cached for a minute. Returns null when missing or when the backend is unreachable. */
export async function publicApi<T>(path: string, params?: Record<string, string | undefined>, revalidate = 60): Promise<T | null> {
  await connection();
  const query = new URLSearchParams(Object.entries(params ?? {}).filter((e): e is [string, string] => Boolean(e[1])));
  try {
    const response = await fetch(`${BACKEND}/api/public/${path}${query.size ? `?${query}` : ""}`, { next: { revalidate }, // The call stays inside the private network; the header keeps Django from redirecting it to HTTPS.
      headers: { Accept: "application/json", "X-Forwarded-Proto": "https" } });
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
