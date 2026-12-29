import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, expect, type Locator, type Page } from "@playwright/test";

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
export const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true });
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

/** Fills every empty required field of a form with a plausible value; `values` (by label) wins and may name optional fields. */
export async function complete(page: Page, scope: Locator, values: Record<string, string | RegExp> = {}) {
  const done = new Set<string>();
  await scope.locator("label[for]").first().waitFor();
  // Choosing one field can reveal others, so go round again until nothing is left.
  for (let round = 0; round < 3; round++) {
    for (const label of await scope.locator("label[for]").all()) {
      const text = (await label.innerText()).trim(), name = text.replace("(اختیاری)", "").trim(), wanted = values[name];
      if (done.has(name) || (text.includes("اختیاری") && wanted === undefined)) continue;
      done.add(name);
      const control = scope.locator(`[id="${await label.getAttribute("for")}"]`), tag = await control.evaluate((e) => e.tagName);
      if (tag === "SELECT") {
        if (typeof wanted === "string") await control.selectOption({ label: wanted });
        else if (!(await control.inputValue())) await control.selectOption({ index: 1 });
      } else if (tag === "BUTTON") {
        if (wanted === undefined && !/انتخاب/.test(await control.innerText())) continue;
        await control.click();
        const today = page.getByRole("button", { name: "امروز", exact: true });
        const options = page.locator("[role=listbox] [role=option]");
        if (typeof wanted === "string") await page.getByLabel("جستجو", { exact: true }).fill(wanted);
        const option = (wanted ? options.filter({ hasText: wanted }) : options).first();
        await today.or(option).first().waitFor();
        await ((await today.count()) ? today : option).click();
      } else if ((await control.getAttribute("type")) !== "file" && (wanted !== undefined || !(await control.inputValue()))) {
        const digits = (await control.getAttribute("inputmode")) !== null;
        await control.fill(typeof wanted === "string" ? wanted : digits ? "5" : `آزمون ${Date.now() % 1e7}`);
      }
    }
  }
}
/** Runs a click and checks that the server accepted the write it caused. */
export async function saves<T = Record<string, unknown>>(page: Page, click: () => Promise<unknown>): Promise<T> {
  const [response] = await Promise.all([page.waitForResponse((r) => r.url().includes("/api/") && r.request().method() !== "GET", { timeout: 30_000 }), click()]);
  const body = await response.text();
  expect(response.ok(), `${response.request().method()} ${response.url()} → ${response.status()} ${body.slice(0, 400)}`).toBeTruthy();
  return (body ? JSON.parse(body) : {}) as T;
}
export const submit = <T = Record<string, unknown>>(page: Page, scope: Locator) => saves<T>(page, () => scope.locator("button[type=submit]").last().click());
/** Opens a create dialog, completes it and saves. */
export async function add<T = Record<string, unknown>>(page: Page, path: string, opener: string | RegExp, values?: Record<string, string | RegExp>) {
  if (path) await page.goto(path);
  await page.getByRole("button", { name: opener }).first().click();
  await complete(page, dialog(page), values);
  const saved = await submit<T>(page, dialog(page));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return saved;
}
/** Presses a button that asks for confirmation, with a reason when one is wanted. */
export async function confirm<T = Record<string, unknown>>(page: Page, opener: Locator, label: string) {
  await opener.click();
  const box = dialog(page), reason = box.locator("textarea");
  if (await reason.count()) await reason.fill("آزمون خودکار");
  return saves<T>(page, () => box.getByRole("button", { name: label, exact: true }).click());
}
