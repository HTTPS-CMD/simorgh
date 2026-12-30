import { getTheme } from "@/lib/api/server";
import { CREST, HEAD } from "@/lib/brand";
import { palette } from "@/lib/theme";

const MARK = (ink: string, accent: string) => `<svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true"><path fill="${ink}" fill-rule="evenodd" d="${HEAD}"/><path fill="${accent}" d="${CREST}"/></svg>`;

/**
 * The service worker stores nothing: prices and accounts must never stay on a phone after sign-out.
 * It only shows a readable page in place of the browser's error while there is no connection.
 */
export async function GET() {
  const c = palette(await getTheme());
  const page = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>اینترنت وصل نیست</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;background:${c.page};color:${c.ink};font:16px/1.9 Vazirmatn,Tahoma,sans-serif">${MARK(c.title, c.orange)}<h1 style="margin:0;font-size:24px;color:${c.title}">اینترنت وصل نیست</h1><p style="margin:0">اتصال گوشی را بررسی کنید و دوباره امتحان کنید.</p><button onclick="location.reload()" style="border:0;border-radius:12px;padding:12px 28px;font:inherit;font-weight:700;background:${c.button};color:${c["button-ink"]}">دوباره</button>`;
  const code = `const PAGE=${JSON.stringify(page)};
addEventListener("install",()=>skipWaiting());
addEventListener("activate",(e)=>e.waitUntil((async()=>{if(registration.navigationPreload)await registration.navigationPreload.enable();await clients.claim()})()));
addEventListener("fetch",(e)=>{if(e.request.mode!=="navigate")return;e.respondWith((async()=>{try{return(await e.preloadResponse)||(await fetch(e.request))}catch{return new Response(PAGE,{status:503,headers:{"Content-Type":"text/html; charset=utf-8"}})}})())});`;
  return new Response(code, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
}
