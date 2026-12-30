import { devices, expect, type Page, test } from "@playwright/test";
import { CASH, dialog, PASSWORD } from "./helpers";

const login = async (page: Page) => {
  await page.getByRole("textbox", { name: "موبایل" }).fill(CASH);
  await page.getByRole("textbox", { name: "رمز عبور" }).fill(PASSWORD);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
  await page.waitForURL("**/portal");
};
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

test("the home page leads to sign-in and then to the steps for an iPhone", async ({ browser }) => {
  const page = await (await browser.newContext({ ...phone, userAgent: SAFARI })).newPage();
  await page.goto("/");
  await page.getByRole("link", { name: "ورود به نسخهٔ وب‌اپلیکیشن" }).click();
  await page.waitForURL("**/login");
  await login(page);
  await expect(dialog(page)).toContainText("Add to Home Screen");
  await page.getByRole("button", { name: "بعداً" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("other browsers on an iPhone are sent to Safari", async ({ browser }) => {
  const page = await (await browser.newContext({ ...phone, userAgent: SAFARI.replace("Version/18.6", "CriOS/140.0") })).newPage();
  await page.goto("/login");
  await login(page);
  await expect(dialog(page)).toContainText("سافاری");
  await expect(page.getByRole("button", { name: "کپی نشانی سایت" })).toBeVisible();
});

test("Chrome on Android installs with one button", async ({ browser }) => {
  const page = await (await browser.newContext({ ...devices["Pixel 7"], defaultBrowserType: undefined } as object)).newPage();
  await page.goto("/login");
  await login(page);
  await expect(dialog(page)).toContainText("منوی سه‌نقطهٔ کروم");
  // Chrome makes the offer itself on a real phone; here the same event is sent by hand.
  await page.evaluate(() => dispatchEvent(Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: async () => { document.title = "prompted"; }, userChoice: Promise.resolve({ outcome: "accepted" }) })));
  await page.getByRole("button", { name: "نصب وب‌اپلیکیشن" }).click();
  await expect(page.getByText(/^نصب شد/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a computer is not asked after a plain sign-in, and the app can be installed", async ({ page, context }) => {
  await page.goto("/login");
  await login(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const cdp = await context.newCDPSession(page);
  const { errors } = await cdp.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.filter((e) => e.errorId !== "in-incognito")).toEqual([]);
  // Without a connection there is a readable page instead of the browser's error.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller ?? new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r))).then(() => null));
  await context.setOffline(true);
  await page.goto("/portal/orders");
  await expect(page.getByRole("heading", { name: "اینترنت وصل نیست" })).toBeVisible();
  await context.setOffline(false);
});
