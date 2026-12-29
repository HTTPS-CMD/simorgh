import { expect, type Page, test } from "@playwright/test";
import { button, RETAILER, signIn } from "./helpers";

const price = /تومان|ریال/, lean = (page: Page) => page.getByRole("article").first().evaluate((e) => getComputedStyle(e).transform);

test("maker, vehicle, parts: links, back button, refresh, filters and view", async ({ page }) => {
  await page.goto("/catalog");
  await expect(page.getByRole("heading", { level: 1, name: "انتخاب خودروساز" })).toBeVisible();
  const main = page.getByRole("main");
  await main.getByRole("link", { name: /ایران‌خودرو/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: /ایران‌خودرو/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /پراید/ })).toHaveCount(0);
  await main.getByLabel("جستجوی خودرو").fill("۲۰۶");
  await expect(main.getByRole("link", { name: /سمند/ })).toHaveCount(0);
  await main.getByRole("link", { name: /پژو ۲۰۶/ }).click();
  const title = page.getByRole("heading", { level: 1, name: "قطعات یدکی پژو ۲۰۶" });
  await expect(title).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("پژو ۲۰۶");
  const all = await page.getByRole("article").count();
  await main.getByRole("button", { name: /رادیاتور/ }).first().click();
  await expect(page).toHaveURL(/category=/);
  await expect.poll(() => page.getByRole("article").count()).toBeLessThan(all);
  const shared = page.url(), some = await page.getByRole("article").count();
  await page.reload();
  await expect(title).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(some);
  await page.goto("/catalog");
  await page.goto(shared);
  await expect(page.getByRole("article")).toHaveCount(some);
  await page.getByRole("link", { name: "تغییر خودرو" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /ایران‌خودرو/ })).toBeVisible();
  await page.goBack();
  await expect(title).toBeVisible();
});

test("guests get neither price nor stock, on the page or from the API", async ({ page, request }) => {
  const body = await (await request.get("/api/public/products/")).text();
  expect(body).not.toMatch(/price|available_quantity|cost/);
  expect((await request.get("/api/portal/products/")).ok()).toBe(false);
  await page.goto("/products/1");
  await expect(page.getByRole("link", { name: "ورود و دیدن قیمت" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(price);
  expect(await page.content()).not.toMatch(/unit_price|available_quantity/);
});

test("old vehicle addresses lead to the catalogue", async ({ page }) => {
  await page.goto("/vehicles");
  await expect(page).toHaveURL(/\/catalog$/);
  await page.goto("/vehicles/1");
  await expect(page).toHaveURL(/\/catalog\/[^/]+\/[^/]+$/);
});

test("cards lean towards the mouse, but not with reduced motion", async ({ browser }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    const context = await browser.newContext({ reducedMotion }), page = await context.newPage();
    await page.goto("/products");
    const card = page.getByRole("article").first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForLoadState("networkidle");
    const box = (await card.boundingBox())!, flat = await lean(page);
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.move(box.x + 12, box.y + 12);
    if (reducedMotion === "reduce") { await page.waitForTimeout(400); expect(await lean(page)).toBe(flat); }
    else {
      await expect.poll(() => lean(page)).not.toBe(flat);
      await page.mouse.move(0, 0);
      await expect.poll(() => lean(page)).toBe(flat);
    }
    await context.close();
  }
});

test("adding to the cart turns the button into a quantity, and the cart follows", async ({ browser }) => {
  const page = await signIn(browser, RETAILER);
  await page.goto("/portal/products?in_stock=true");
  const card = page.getByRole("article").filter({ has: button(page, "افزودن به سبد") }).first(), name = (await card.getByRole("link").first().getAttribute("aria-label"))!;
  await expect(card).toContainText(price);
  const mine = page.getByRole("article").filter({ has: page.getByRole("link", { name, exact: true }) });
  await button(page, "افزودن به سبد").first().click();
  await mine.getByRole("button", { name: "یکی بیشتر" }).click();
  await page.goto("/portal/cart");
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: `حذف ${name}` }).click();
  await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
});

test("on a phone: filters open from below, the bottom bar navigates, nothing scrolls sideways", async ({ browser }) => {
  const page = await signIn(browser, RETAILER);
  await page.setViewportSize({ width: 375, height: 812 });
  const bar = page.getByRole("navigation", { name: "دسترسی سریع" });
  await bar.getByRole("link", { name: "کاتالوگ" }).click();
  await expect(page).toHaveURL(/\/portal\/catalog$/);
  await page.goto("/portal/products");
  await page.getByRole("button", { name: /^فیلتر/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(500);
  const box = (await sheet.boundingBox())!;
  expect(Math.round(box.y + box.height)).toBe(812);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  for (const path of ["/portal", "/portal/products", "/portal/cart", "/portal/orders", "/", "/catalog"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
