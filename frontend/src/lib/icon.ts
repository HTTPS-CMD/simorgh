import { CREST, CREST_SMALL, HEAD, HEAD_SMALL, WORDS, WORDS_WIDTH } from "./brand";
import type { Theme } from "./theme";
import { palette } from "./theme";

const mark = (head: string, crest: string, ink: string, accent: string) => `<path fill="${ink}" fill-rule="evenodd" d="${head}"/><path fill="${accent}" d="${crest}"/>`;

/** The sign of the site in the colours of the theme. `small` is the drawing for browser tabs; `scale` leaves the margin that Android cuts into a circle. */
export function iconSvg(theme: Theme, { rounded = false, small = false, scale = 0.72 } = {}) {
  const c = palette(theme);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${rounded ? 13 : 0}" fill="${c.navy}"/><g transform="translate(32 32) scale(${scale}) translate(-32.5 -31)">${small ? mark(HEAD_SMALL, CREST_SMALL, c.white, c.glow) : mark(HEAD, CREST, c.white, c.glow)}</g></svg>`;
}

/** The picture that goes with a shared link when the page has none of its own. */
export function shareSvg(theme: Theme) {
  const c = palette(theme), k = 330 / 64, width = (WORDS_WIDTH + 76) * k * 0.62, x = (1200 - width) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${c.navy}"/><rect y="606" width="1200" height="24" fill="${c.glow}"/><g transform="translate(${x} 205) scale(${k * 0.62})"><path fill="${c.white}" d="${WORDS}"/><g transform="translate(${WORDS_WIDTH + 12} 0)">${mark(HEAD, CREST, c.white, c.glow)}</g></g></svg>`;
}
