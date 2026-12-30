import { toEn } from "./format";

/** The same checks as backend/apps/checkout/banking.py, so that mistakes show up while typing. The server decides. */
export const cardDigits = (value: string) => toEn(value).replace(/\D/g, "").slice(0, 16);
export const groupCard = (digits: string) => digits.replace(/(.{4})(?=.)/g, "$1 ");
export function isCard(digits: string) {
  if (!/^\d{16}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  return [...digits].reduce((sum, d, i) => { const n = Number(d) * (i % 2 ? 1 : 2); return sum + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
}
export const cleanIban = (value: string) => toEn(value).toUpperCase().replace(/[^\dA-Z]/g, "").replace(/^IR/, "").replace(/\D/g, "").slice(0, 24);
/** Takes the 24 digits after IR. */
export function isIban(digits: string) {
  if (!/^\d{24}$/.test(digits)) return false;
  return BigInt(`${digits.slice(2)}1827${digits.slice(0, 2)}`) % 97n === 1n;
}
export const groupIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, "$1 ");
