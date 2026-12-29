import { getTheme } from "@/lib/api/server";
import { palette } from "@/lib/theme";

/** The sign of the site in the browser tab: ten feathers in the colours of the theme. */
export async function GET() {
  const c = palette(await getTheme());
  const feathers = Array.from({ length: 10 }, (_, i) => `<path d="M0-15C4-23 5.4-36 3-48.5C-1.8-40-3.2-26 0-15Z" transform="rotate(${i * 36}) scale(2.6 1)" fill="${i < 3 ? c.glow : c.white}"/>`).join("");
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62 -62 124 124"><rect x="-62" y="-62" width="124" height="124" rx="28" fill="${c.navy}"/>${feathers}<circle r="8" fill="${c.glow}"/></svg>`, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" } });
}
