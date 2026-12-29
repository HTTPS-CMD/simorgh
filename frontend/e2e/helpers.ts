import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Page } from "@playwright/test";

/** The password of the demo accounts lives only in the seed command. */
export const PASSWORD = /DEMO_PASSWORD = "(.+?)"/.exec(readFileSync(join(process.cwd(), "../backend/apps/system_settings/management/commands/seed_demo.py"), "utf8"))![1];
export const STAFF = { admin: "09100000001", sales: "09100000002", finance: "09100000003", salesEmployee: "09100000004" };
export const RETAILER = "09110000001", TECHNICIAN = "09110000011";

export async function signIn(browser: Browser, mobile: string, password = PASSWORD) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByRole("textbox", { name: "موبایل" }).fill(mobile);
  await page.getByLabel("رمز عبور").first().fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
  await page.waitForURL(/\/(admin|portal)/);
  return page;
}
export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const dialog = (page: Page) => page.getByRole("dialog").last();
export const said = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible();
/** A valid Iranian national id made from nine digits. */
export function nationalId(nine: string) {
  const r = [...nine].reduce((s, d, i) => s + Number(d) * (10 - i), 0) % 11;
  return nine + (r < 2 ? r : 11 - r);
}
export async function api<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(`/api/${path}`);
  expect(response.ok(), `${path}: ${response.status()}`).toBeTruthy();
  return response.json();
}
