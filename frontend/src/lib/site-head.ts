import type { Metadata, Viewport } from "next";
import { getTheme } from "@/lib/api/server";
import { getSeo } from "@/lib/seo";
import { palette } from "@/lib/theme";

/** Head that all pages for visitors share: search engine codes, and hiding the site when the panel says so. */
export async function siteMetadata(): Promise<Metadata> {
  const seo = await getSeo(), v = seo?.verify;
  const other = Object.fromEntries([["msvalidate.01", v?.bing], ["p:domain_verify", v?.pinterest]].filter((e): e is [string, string] => Boolean(e[1])));
  return { verification: { google: v?.google || undefined, yandex: v?.yandex || undefined, other }, ...(seo?.blocked && { robots: { index: false, follow: false } }) };
}

/** The browser bar of phones follows the site header. */
export async function siteViewport(): Promise<Viewport> {
  return { themeColor: palette(await getTheme()).navy };
}
