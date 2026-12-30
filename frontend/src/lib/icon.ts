import type { Theme } from "./theme";
import { palette } from "./theme";

/** The sign of the site in the colours of the theme. `rounded` is for browser tabs; `scale` leaves the margin that Android cuts into a circle. */
export function iconSvg(theme: Theme, { rounded = false, scale = 1 } = {}) {
  const c = palette(theme);
  const feathers = Array.from({ length: 10 }, (_, i) => `<path d="M0-15C4-23 5.4-36 3-48.5C-1.8-40-3.2-26 0-15Z" transform="rotate(${i * 36}) scale(2.6 1)" fill="${i < 3 ? c.glow : c.white}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62 -62 124 124"><rect x="-62" y="-62" width="124" height="124" rx="${rounded ? 28 : 0}" fill="${c.navy}"/><g transform="scale(${scale})">${feathers}<circle r="8" fill="${c.glow}"/></g></svg>`;
}
