/** Jalali calendar conversion (jalaali algorithm by Behrang Noruzi Niya, public formulas). */
const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
const div = (a: number, b: number) => Math.trunc(a / b);
const mod = (a: number, b: number) => a - Math.trunc(a / b) * b;

function yearInfo(jy: number) {
  const gy = jy + 621;
  let leapJ = -14, jp = BREAKS[0], jump = 0;
  for (let i = 1; i < BREAKS.length; i++) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number) {
  const d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
}
function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gm = mod(div(i, 153), 12) + 1;
  return { y: div(j, 1461) - 100100 + div(8 - gm, 6), m: gm, d: div(mod(i, 153), 5) + 1 };
}

export type JDate = { y: number; m: number; d: number };
const pad = (n: number) => String(n).padStart(2, "0");

export const isLeap = (jy: number) => yearInfo(jy).leap === 0;
export const monthLength = (y: number, m: number) => (m <= 6 ? 31 : m <= 11 ? 30 : isLeap(y) ? 30 : 29);

export function toIso({ y, m, d }: JDate) {
  const info = yearInfo(y);
  const g = d2g(g2d(info.gy, 3, info.march) + (m - 1) * 31 - div(m, 7) * (m - 7) + d - 1);
  return `${g.y}-${pad(g.m)}-${pad(g.d)}`;
}
export function fromIso(iso: string): JDate {
  const [gy, gm, gd] = iso.slice(0, 10).split("-").map(Number);
  const jdn = g2d(gy, gm, gd);
  let y = gy - 621;
  const info = yearInfo(y);
  let k = jdn - g2d(gy, 3, info.march);
  if (k >= 0) {
    if (k <= 185) return { y, m: 1 + div(k, 31), d: mod(k, 31) + 1 };
    k -= 186;
  } else {
    y -= 1;
    k += 179 + (info.leap === 1 ? 1 : 0);
  }
  return { y, m: 7 + div(k, 30), d: mod(k, 30) + 1 };
}
/** 0 = Saturday */
export const weekday = (date: JDate) => (new Date(`${toIso(date)}T12:00:00Z`).getUTCDay() + 1) % 7;
export const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
export const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date());
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
