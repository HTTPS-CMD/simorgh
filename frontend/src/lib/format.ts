import { fromIso } from "./jalali";

export type MoneyUnit = "toman" | "rial";
export const UNIT_LABEL: Record<MoneyUnit, string> = { toman: "تومان", rial: "ریال" };

const FA = "۰۱۲۳۴۵۶۷۸۹";
/** Persian digits. Codes such as INV-1405-000012 stay Latin and keep their direction inside Persian text. */
export const toFa = (value: string | number) => String(value).replace(/[A-Za-z][\w-]*|\d/g, (m) => (m >= "0" && m <= "9" ? FA[Number(m)] : /\d/.test(m) ? `\u2066${m}\u2069` : m));
/** Persian and Arabic digits to Latin, for values that go to the API. */
export const toEn = (value: string) => value.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

export const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
export const formatNumber = (value: number | string | null | undefined) => {
  if (value === null || value === undefined || value === "") return "-";
  const text = String(value), negative = text.startsWith("-");
  const [whole, fraction] = text.replace("-", "").split(".");
  const rest = fraction?.replace(/0+$/, "");
  return toFa(`${group(whole)}${rest ? `٫${rest}` : ""}`) + (negative ? "−" : "");
};

/** Amounts are stored in Rial. */
export function moneyDigits(rial: string | number | null | undefined, unit: MoneyUnit) {
  if (rial === null || rial === undefined || rial === "") return null;
  const text = String(rial).split(".")[0], negative = text.startsWith("-"), digits = text.replace("-", "").replace(/^0+(?=\d)/, "");
  if (unit === "rial") return { negative, whole: digits, fraction: "" };
  const padded = digits.padStart(2, "0");
  const last = padded.slice(-1);
  return { negative, whole: padded.slice(0, -1).replace(/^0+(?=\d)/, ""), fraction: last === "0" ? "" : last };
}
export function formatMoney(rial: string | number | null | undefined, unit: MoneyUnit, label = true) {
  const parts = moneyDigits(rial, unit);
  if (!parts) return "-";
  const body = toFa(group(parts.whole) + (parts.fraction ? `٫${parts.fraction}` : ""));
  const zero = parts.whole === "0" && !parts.fraction;
  return `${body}${parts.negative && !zero ? "−" : ""}${label ? ` ${UNIT_LABEL[unit]}` : ""}`;
}
export function compactMoney(rial: string | number, unit: MoneyUnit) {
  const value = Number(rial) / (unit === "toman" ? 10 : 1);
  const steps: [number, string][] = [[1e9, "میلیارد"], [1e6, "میلیون"], [1e3, "هزار"]];
  for (const [size, name] of steps) if (Math.abs(value) >= size) return `${formatNumber((value / size).toFixed(Math.abs(value) / size >= 100 ? 0 : 1))} ${name}`;
  return formatNumber(Math.round(value));
}

const inTehran = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });

export function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const iso = value.length > 10 ? inTehran.format(new Date(value)) : value;
  const { y, m, d } = fromIso(iso);
  return toFa(`${y}/${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}`);
}
export const formatDateTime = (value: string | null | undefined) => (value ? `${formatDate(value)}، ${toFa(clock.format(new Date(value)))}` : "-");
export const yearRange = (from?: number | null, to?: number | null) => (from ? `${toFa(from)} تا ${to ? toFa(to) : "امروز"}` : to ? `تا ${toFa(to)}` : "");
