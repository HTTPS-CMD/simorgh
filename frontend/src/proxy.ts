import { type NextFetchEvent, type NextRequest, NextResponse } from "next/server";

type Rule = { source: string; target: string; match: "exact" | "prefix"; code: 301 | 302 | 307 | 410 };
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8100", FRESH = 30_000;
const HEADERS = { Accept: "application/json", "Content-Type": "application/json", "X-Forwarded-Proto": "https" };
/** Shared with /cache/clear, which empties it. */
const store = globalThis as { simorghRedirects?: { at: number; rules: Rule[] } };

async function rules() {
  const kept = store.simorghRedirects;
  if (kept && Date.now() - kept.at < FRESH) return kept.rules;
  try {
    const response = await fetch(`${BACKEND}/api/public/seo/redirects/`, { headers: HEADERS, cache: "no-store", signal: AbortSignal.timeout(1500) });
    store.simorghRedirects = { at: Date.now(), rules: response.ok ? await response.json() : (kept?.rules ?? []) };
  } catch {
    store.simorghRedirects = { at: Date.now(), rules: kept?.rules ?? [] };
  }
  return store.simorghRedirects.rules;
}

/** Applies the redirects of the SEO section. */
export async function proxy(request: NextRequest, event: NextFetchEvent) {
  let path = request.nextUrl.pathname;
  try { path = decodeURIComponent(path); } catch { return NextResponse.next(); }
  path = path.replace(/\/+$/, "") || "/";
  const all = await rules();
  const rule = all.find((r) => r.source === path) ?? all.filter((r) => r.match === "prefix" && path.startsWith(`${r.source}/`)).sort((a, b) => b.source.length - a.source.length)[0];
  if (!rule) return NextResponse.next();
  event.waitUntil(fetch(`${BACKEND}/api/public/seo/redirects/`, { method: "POST", headers: HEADERS, body: JSON.stringify({ path }) }).catch(() => null));
  if (rule.code === 410) return new NextResponse('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>این صفحه حذف شده است</title><body style="font-family:Tahoma,sans-serif;padding:4rem 1.5rem;text-align:center;color:#020c79"><img src="/brand/mark.svg" alt="" width="72" height="72"><h1>این صفحه حذف شده است</h1><p><a href="/">رفتن به صفحهٔ اصلی</a></p>', { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } });
  // Next turns an address on its own origin into a relative one, so the visitor stays on the host they came in with.
  const target = new URL(rule.target + (rule.match === "prefix" ? path.slice(rule.source.length) : ""), request.nextUrl.origin);
  if (!target.search && target.origin === request.nextUrl.origin) target.search = request.nextUrl.search;
  return NextResponse.redirect(target, rule.code);
}
export const config = { matcher: ["/((?!api|_next|admin|portal|cache|images|icon.svg|app-icon|manifest.webmanifest|sw.js|theme.css|favicon.ico|share.png|brand/|robots.txt|sitemap.xml).*)"] };
