"use client";
import { useSyncExternalStore } from "react";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { simorghInstall?: PromptEvent } }

/** Where the visitor is, as far as installing goes. */
export type Device = "ios-safari" | "ios-other" | "android-chrome" | "android-other" | "desktop";
export function device(): Device {
  const ua = navigator.userAgent;
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA|Instagram|FBA[NV]|Line\/|Telegram/.test(ua) || !/Safari\//.test(ua) ? "ios-other" : "ios-safari";
  if (/Android/.test(ua)) return /Chrome\//.test(ua) && !/; wv\)|SamsungBrowser|EdgA|OPR\/|Firefox|Instagram|FBA[NV]/.test(ua) ? "android-chrome" : "android-other";
  return "desktop";
}
export const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** The browser's own install window, when it offers one (Chrome and its relatives). */
export const useInstallOffer = () => useSyncExternalStore((run) => {
  const names = ["simorgh-install", "appinstalled"];
  names.forEach((n) => addEventListener(n, run));
  return () => names.forEach((n) => removeEventListener(n, run));
}, () => Boolean(window.simorghInstall), () => false);
export async function install() {
  const offer = window.simorghInstall;
  if (!offer) return false;
  window.simorghInstall = undefined; // it works only once
  await offer.prompt();
  const { outcome } = await offer.userChoice;
  dispatchEvent(new Event("simorgh-install"));
  return outcome === "accepted";
}

const ASK = "simorgh-install", LATER = "simorgh-install-later", WEEK = 7 * 86_400_000;
const attempt = <T,>(run: () => T) => { try { return run(); } catch { return null; } };
/** "app": the visitor asked for the app on the home page. "login": a plain sign-in. The panel reads it once it opens. */
export const offerInstall = (why: "app" | "login") => attempt(() => { if (why === "app" || !sessionStorage.getItem(ASK)) sessionStorage.setItem(ASK, why); });
/** After a plain sign-in only phones are asked, and "later" is respected for a week. */
export function shouldOffer(askedOnly: boolean) {
  const why = attempt(() => sessionStorage.getItem(ASK));
  if (!why || isInstalled()) return false;
  if (why === "app") return true;
  return !askedOnly && device() !== "desktop" && Date.now() > Number(attempt(() => localStorage.getItem(LATER)) ?? 0);
}
export const putOff = () => attempt(() => { sessionStorage.removeItem(ASK); localStorage.setItem(LATER, String(Date.now() + WEEK)); });
