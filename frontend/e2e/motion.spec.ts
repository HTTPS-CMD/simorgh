import { expect, test } from "@playwright/test";
import { button, signIn, STAFF } from "./helpers";

test("without JavaScript every section of the home page is there", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "همکار ما شوید" })).toBeVisible();
  const hidden = await page.locator("[data-reveal]").evaluateAll((all) => all.filter((e) => getComputedStyle(e).opacity !== "1").length).catch(() => 0);
  expect(hidden).toBe(0);
});

test("sections appear when reached, in more than one way", async ({ page }) => {
  await page.goto("/");
  const ways = await page.locator("[data-reveal]").evaluateAll((all) => [...new Set(all.map((e) => (e as HTMLElement).dataset.reveal))]);
  expect(ways.length).toBeGreaterThanOrEqual(4);
  const last = page.locator("[data-reveal]").last();
  await expect(last).toHaveCSS("opacity", "0");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveCSS("opacity", "1");
});

test("reduced motion: nothing runs or travels", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  for (const path of ["/", "/login"]) {
    await page.goto(path);
    expect(await page.locator(".moves").evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).animationName))])).toEqual(["none"]);
  }
});

test("admin menu: accordion, narrow with flyouts, remembered without a jump, drawer on phones", async ({ browser }) => {
  const page = await signIn(browser, STAFF.admin), menu = page.getByRole("navigation", { name: "منوی پنل" }), aside = page.locator("aside");
  await page.goto("/admin/brands");
  await expect(menu.getByRole("link", { name: "برندها" })).toHaveAttribute("aria-current", "page");
  await button(page, "انبار").click();
  await expect(menu.getByRole("link", { name: "موجودی", exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "برندها" })).toBeHidden();
  const wide = (await aside.boundingBox())!;
  expect(Math.round(wide.x + wide.width)).toBe(page.viewportSize()!.width);
  await button(page, "جمع کردن فهرست").click();
  const narrow = (await aside.boundingBox())!.width;
  expect(narrow).toBeLessThan(80);
  // Pointer, then keyboard.
  await menu.getByRole("link", { name: /^پرداخت/ }).hover();
  await expect(menu.getByRole("link", { name: "پی‌استار" })).toBeVisible();
  await page.mouse.move(400, 500);
  await expect(menu.getByRole("link", { name: "پی‌استار" })).toHaveCount(0);
  await menu.getByRole("link", { name: "انبار", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "موجودی", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu.getByRole("link", { name: "موجودی", exact: true })).toHaveCount(0);
  // The width is right from the first paint of the next visit.
  await page.route("**/api/auth/session/", async (r) => { await new Promise((ok) => setTimeout(ok, 600)); await r.continue(); });
  await page.reload({ waitUntil: "commit" });
  await expect(page.locator(".area-side").first()).toBeVisible();
  expect((await page.locator(".area-side").first().boundingBox())!.width).toBe(narrow);
  await expect(aside).toBeVisible();
  expect((await aside.boundingBox())!.width).toBe(narrow);
  await button(page, "باز کردن فهرست").click();
  await expect(button(page, "جمع کردن فهرست")).toBeVisible();
  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "باز کردن منو").click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("link", { name: "داشبورد" })).toBeVisible();
  for (let i = 0; i < 40; i++) await page.keyboard.press("Tab");
  expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});
