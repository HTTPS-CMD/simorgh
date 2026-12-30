/** The colour system. An administrator picks a few codes; everything else (hover, soft grounds, the ink on a colour) is worked out here so that text stays readable. */
export type ThemeKey =
  | "brand" | "accent" | "page" | "card" | "title" | "ink" | "muted" | "line"
  | "header" | "header_ink" | "notice" | "notice_ink" | "banner_blue" | "banner_orange" | "banner_light" | "story" | "cta" | "map" | "footer" | "footer_ink"
  | "button" | "button_ink" | "button2" | "button2_ink" | "field" | "field_line"
  | "side" | "side_ink" | "side_mark" | "chart" | "ok" | "bad" | "wait" | "info";
/** Only the colours somebody chose; an empty one counts as not chosen. */
export type Theme = Partial<Record<ThemeKey, string>>;

const WHITE = "#ffffff", BLACK = "#000000";
const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, share: number) => { const x = parts(a), y = parts(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, "0")).join("")}`; };
const light = (hex: string) => { const [r, g, b] = parts(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Moves a colour towards black or white until it can be read on that ground. */
function readable(color: string, ground: string, ratio: number) {
  const end = contrast(WHITE, ground) > contrast(BLACK, ground) ? WHITE : BLACK;
  let out = color;
  for (let share = 0.05; contrast(out, ground) < ratio && share <= 1; share += 0.05) out = mix(color, end, share);
  return out;
}

/** Accepts ff7c01, #FF7C01 and #f70. Empty stays empty; anything else is null. */
export function cleanHex(text: string) {
  const digits = text.trim().replace(/^#/, "").toLowerCase();
  if (!digits) return "";
  if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
  return /^[0-9a-f]{3}$/.test(digits) ? `#${[...digits].map((c) => c + c).join("")}` : null;
}

function work(t: Theme) {
  const brand = t.brand || "#020c79", accent = t.accent || "#ff7c01", page = t.page || "#f3f4fc", card = t.card || WHITE;
  const ink = t.ink || "#2a2f4a", muted = t.muted || "#5d6482", line = t.line || "#dfe2f1";
  let deep = brand;
  for (let share = 0.36; share <= 1; share += 0.06) { deep = mix(brand, BLACK, share); if (light(deep) < 0.03) break; }
  const on = (ground: string) => (contrast(WHITE, ground) >= 4.5 ? WHITE : contrast(deep, ground) >= 4.5 ? deep : contrast(WHITE, ground) > contrast(BLACK, ground) ? WHITE : BLACK);
  /** The usual colour where it can be read, otherwise plain light or dark. */
  const keep = (color: string, ground: string) => (contrast(color, ground) >= 4.5 ? color : on(ground));
  const hover = (ground: string) => (on(ground) === WHITE ? mix(ground, contrast(WHITE, ground) > 8 ? WHITE : BLACK, 0.14) : mix(ground, WHITE, 0.2));
  const title = t.title || readable(readable(brand, card, 4.5), page, 4.5), header = t.header || card, notice = t.notice || accent;
  const blue = t.banner_blue || brand, orange = t.banner_orange || accent, pale = t.banner_light || mix(brand, WHITE, 0.9), story = t.story || brand, cta = t.cta || accent, map = t.map || brand;
  const footer = t.footer || deep, button = t.button || accent, button2 = t.button2 || brand, field = t.field || card, side = t.side || brand, mark = t.side_mark || accent, sideInk = t.side_ink || on(side);
  // The open item of the menu is lighter where the text allows it, otherwise darker, so that its text stays readable.
  const raised = mix(side, sideInk, 0.13), sideOn = contrast(sideInk, raised) >= 4.6 ? raised : mix(side, light(sideInk) > light(side) ? BLACK : WHITE, 0.2);
  // On dark cards the original status colours are lightened; a chosen one is used as it is.
  const state = (chosen: string | undefined, original: string) => chosen || (contrast(original, mix(card, original, 0.1)) >= 4.5 ? original : readable(original, card, 6));
  const status = { ok: state(t.ok, "#1f7a4d"), bad: state(t.bad, "#b3322b"), wait: state(t.wait, "#8a6100"), info: state(t.info, "#2440c4") };
  return {
    navy: brand, "navy-deep": deep, "navy-soft": mix(brand, WHITE, 0.16), white: on(brand), glow: readable(accent, brand, 3),
    orange: accent, "orange-deep": mix(accent, BLACK, 0.09), "orange-light": mix(accent, WHITE, 0.4), "orange-ink": readable(accent, card, 5), "orange-soft": mix(card, accent, 0.11), "on-orange": on(accent),
    page, card, title, ink, muted, line, "steel-soft": mix(brand, WHITE, 0.85), steel: mix(brand, WHITE, 0.72), "steel-deep": mix(brand, WHITE, 0.56),
    header, "header-ink": t.header_ink || keep(title, header), "header-text": t.header_ink || keep(ink, header), "page-ink": keep(ink, page),
    notice, "notice-ink": t.notice_ink || on(notice), "notice-alt": t.notice || brand, "notice-alt-ink": t.notice_ink || on(t.notice || brand),
    blue, "blue-ink": on(blue), "blue-glow": readable(accent, blue, 3), flame: orange, "flame-ink": on(orange), "flame-glow": contrast(WHITE, orange) >= 2.4 ? WHITE : on(orange),
    pale, "pale-ink": keep(title, pale), "pale-glow": readable(accent, pale, 4.5),
    story, "story-ink": on(story), "story-glow": readable(accent, story, 3), cta, "cta-ink": on(cta), map, "map-off": mix(map, card, 0.78), "map-off-hover": mix(map, card, 0.66),
    footer, "footer-ink": t.footer_ink || on(footer),
    button, "button-ink": t.button_ink || on(button), "button-hover": hover(button), button2, "button2-ink": t.button2_ink || on(button2), "button2-hover": hover(button2),
    field, "field-ink": keep(ink, field), "field-line": t.field_line || mix(line, brand, 0.12),
    side, "side-ink": sideInk, "side-on": sideOn, "side-soft": readable(mix(sideInk, side, 0.2), side, 4.6), "side-mark": mark, "side-mark-ink": on(mark), chart: t.chart || readable(mix(brand, WHITE, 0.14), card, 3),
    ...status, "ok-soft": mix(card, status.ok, 0.1), "bad-soft": mix(card, status.bad, 0.1), "wait-soft": mix(card, status.wait, 0.1), "info-soft": mix(card, status.info, 0.1), "on-bad": on(status.bad),
  };
}
export type Token = keyof ReturnType<typeof work>;

/** Where the original design was tuned by eye instead of by the rules above. globals.css carries the same values. */
const TUNED: Partial<Record<Token, string>> = {
  "navy-deep": "#01074d", "navy-soft": "#1c2ab0", "orange-deep": "#e86f00", "orange-light": "#ffb066", "orange-ink": "#ad4a00", "orange-soft": "#fff1e2", "on-orange": "#01074d",
  "steel-soft": "#d9ddf2", steel: "#b9c0e4", "steel-deep": "#8f98d0", "notice-ink": "#01074d", "flame-ink": "#01074d", pale: "#e6e9fb", "pale-glow": "#ad4a00", "cta-ink": "#01074d",
  "map-off": "#c9cfee", "map-off-hover": "#aab2e6", footer: "#01074d", "button-ink": "#01074d", "button-hover": "#ff9533", "button2-hover": "#1c2ab0", "field-line": "#c6cbe4", "side-mark-ink": "#01074d", chart: "#2236c0",
  "ok-soft": "#e7f4ed", "bad-soft": "#fbebea", "wait-soft": "#fdf5da", "info-soft": "#e8ecfd",
};
const START = work({});
export function palette(theme: Theme): Record<Token, string> {
  const now = work(theme);
  return Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v === START[k as Token] ? (TUNED[k as Token] ?? v) : v])) as Record<Token, string>;
}
export const cssVars = (theme: Theme) => Object.fromEntries(Object.entries(palette(theme)).map(([k, v]) => [`--color-${k}`, v]));

/** The style sheet that lays the chosen colours over the original ones. Codes are checked again because they end up inside CSS. */
export function themeCss(theme: Theme) {
  const safe = Object.fromEntries(Object.entries(theme).filter(([, v]) => /^#[0-9a-f]{6}$/.test(v)));
  const original = cssVars({}), changed = Object.entries(cssVars(safe)).filter(([k, v]) => original[k] !== v);
  return changed.length ? `:root{${changed.map(([k, v]) => `${k}:${v}`).join(";")}}` : "";
}

/** The colour that shows in the picker of a key while nothing is chosen for it. */
export const SHOWN: Record<ThemeKey, Token> = {
  brand: "navy", accent: "orange", page: "page", card: "card", title: "title", ink: "ink", muted: "muted", line: "line", header: "header", header_ink: "header-ink", notice: "notice", notice_ink: "notice-ink",
  banner_blue: "blue", banner_orange: "flame", banner_light: "pale", story: "story", cta: "cta", map: "map", footer: "footer", footer_ink: "footer-ink", button: "button", button_ink: "button-ink", button2: "button2", button2_ink: "button2-ink",
  field: "field", field_line: "field-line", side: "side", side_ink: "side-ink", side_mark: "side-mark", chart: "chart", ok: "ok", bad: "bad", wait: "wait", info: "info",
};
const PAIRS: [Token, Token, string][] = [
  ["title", "card", "تیترها روی کارت"], ["title", "page", "تیترها روی زمینهٔ صفحه"], ["ink", "card", "متن روی کارت"], ["ink", "page", "متن روی زمینهٔ صفحه"], ["muted", "card", "متن کم‌رنگ روی کارت"], ["muted", "page", "متن کم‌رنگ روی زمینهٔ صفحه"],
  ["header-ink", "header", "نوشتهٔ سربرگ"], ["notice-ink", "notice", "نوشتهٔ نوار اعلان"], ["footer-ink", "footer", "نوشتهٔ پابرگ"], ["button-ink", "button", "نوشتهٔ دکمهٔ اصلی"], ["button2-ink", "button2", "نوشتهٔ دکمهٔ دوم"],
  ["side-ink", "side", "نوشتهٔ منوی پنل"], ["ok", "ok-soft", "رنگ «موفق»"], ["bad", "bad-soft", "رنگ «خطا»"], ["wait", "wait-soft", "رنگ «در انتظار»"], ["info", "info-soft", "رنگ «اطلاع»"],
];
/** What people would struggle to read (WCAG AA, 4.5 to 1) or to see. */
export function hardToRead(theme: Theme) {
  const now = palette(theme);
  const list = PAIRS.filter(([a, b]) => contrast(now[a], now[b]) < 4.5).map(([, , text]) => text);
  if (contrast(now.button, now.card) < 1.25) list.push("دکمهٔ اصلی روی کارت، چون روشنی‌شان نزدیک است");
  if (contrast(now.button, now.blue) < 1.25) list.push("دکمهٔ اصلی روی بنر آبی، چون روشنی‌شان نزدیک است");
  if (contrast(now.button2, now.card) < 1.25) list.push("دکمهٔ دوم روی کارت، چون روشنی‌شان نزدیک است");
  return list;
}
