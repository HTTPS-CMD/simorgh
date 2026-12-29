import { expect, type Page, test } from "@playwright/test";
import { button, dialog, said, signIn, STAFF } from "./helpers";

const stamp = () => Date.now() % 1e7;
/** Straight to the API, so the site is not refreshed by the panel's own save. */
async function write(page: Page, method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, data?: object) {
  const token = (await page.context().cookies()).find((c) => c.name === "simorgh_csrf")!.value;
  const answer = await page.request.fetch(`/api/${path}`, { method, data, headers: { "X-CSRFToken": token } });
  expect(answer.ok(), `${method} ${path} → ${answer.status()}`).toBeTruthy();
  return answer.status() === 204 ? null : answer.json();
}

test.describe.configure({ mode: "serial" });

test("an announcement saved in the panel is on the home page at once", async ({ browser, page }) => {
  const admin = await signIn(browser, STAFF.admin), text = `اعلان ${stamp()}`;
  await admin.goto("/admin/site");
  await admin.getByRole("tab", { name: "نوار اعلان" }).or(button(admin, "نوار اعلان")).first().click();
  await button(admin, "اعلان جدید").click();
  await dialog(admin).getByLabel("متن اعلان").fill(text);
  await dialog(admin).getByLabel("نشانی مقصد").fill("/about");
  await button(dialog(admin), "ذخیره").click();
  await said(admin, "ذخیره شد");
  await page.goto("/");
  const link = page.getByRole("region", { name: "اعلان‌ها" }).getByRole("link", { name: text });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("href", "/about");
});

test("the clear cache button shows a change the site had not picked up", async ({ browser, page }) => {
  const admin = await signIn(browser, STAFF.admin), text = `اعلان ${stamp()}`;
  await page.goto("/");
  await write(admin, "POST", "admin/notices/", { text });
  await page.reload();
  await expect(page.getByText(text)).toHaveCount(0);
  await admin.goto("/admin");
  await button(admin, "پاک کردن کش").click();
  await said(admin, "کش سایت صفر شد");
  await page.reload();
  await expect(page.getByText(text).first()).toBeAttached();
});

test("banners turn, and one button stops everything that moves", async ({ page }) => {
  await page.goto("/");
  const hero = page.getByRole("region", { name: "پیشنهادها و خبرها" }), title = hero.getByRole("heading", { level: 2 }), first = await title.innerText();
  await hero.getByRole("button", { name: "بنر بعدی" }).click();
  await expect(title).not.toHaveText(first);
  await page.getByRole("button", { name: "توقف حرکت‌های صفحه" }).click();
  await page.mouse.move(5, 5);
  const states = await page.locator(".moves").evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).animationPlayState))]);
  expect(states).toEqual(["paused"]);
  await page.reload();
  await expect(page.getByRole("button", { name: "پخش حرکت‌های صفحه" })).toBeVisible();
});

test("a page's SEO is scored while typing and changes its head", async ({ browser, page }) => {
  const admin = await signIn(browser, STAFF.admin), title = `دربارهٔ پخش لوازم یدکی ${stamp()}`;
  await admin.goto("/admin/seo");
  await admin.getByRole("tab", { name: "صفحه‌ها و محتوا" }).or(button(admin, "صفحه‌ها و محتوا")).first().click();
  await admin.getByRole("button", { name: "ویرایش سئوی دربارهٔ ما" }).click();
  const box = dialog(admin);
  await box.getByLabel("کلیدواژهٔ اصلی").fill("لوازم یدکی");
  await box.getByLabel("عنوان سئو").fill(title);
  await expect(box.getByText("کلیدواژه در عنوان هست.")).toBeVisible();
  await expect(box.getByRole("group", { name: "پیش‌نمایش گوگل" })).toContainText(title);
  await button(box, "ذخیره").click();
  await said(admin, "سئوی صفحه ذخیره شد");
  await page.goto("/about");
  await expect(page).toHaveTitle(title);
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", /\/about$/);
  await write(admin, "PUT", "admin/seo/item/?kind=page&key=/about", { title: "", keyword: "", noindex: true });
  await button(admin, "پاک کردن کش").click();
  await said(admin, "کش سایت صفر شد");
  await page.reload();
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/about<");
  await write(admin, "PUT", "admin/seo/item/?kind=page&key=/about", { noindex: false });
  await button(admin, "پاک کردن کش").click();
});

test("a broken address is listed and then sent to its new place", async ({ browser, page }) => {
  const admin = await signIn(browser, STAFF.admin), path = `/old-${stamp()}`;
  expect((await page.goto(path))!.status()).toBe(404);
  await admin.goto("/admin/seo");
  await admin.getByRole("tab", { name: "خطاهای ۴۰۴" }).or(button(admin, "خطاهای ۴۰۴")).first().click();
  await admin.getByRole("searchbox").first().fill(path);
  const row = admin.getByRole("row").filter({ hasText: path });
  await expect(row).toHaveCount(1);
  await button(row, "تغییر مسیر").click();
  await dialog(admin).getByLabel("نشانی تازه").fill("/catalog");
  await button(dialog(admin), "ذخیره").click();
  await said(admin, "تغییر مسیر ساخته شد");
  const answer = await page.request.get(path, { maxRedirects: 0 });
  expect([answer.status(), answer.headers().location]).toEqual([301, "/catalog"]);
});

test("a category has its own page, crumbs and hidden prices", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region", { name: "دسته‌های قطعات" }).getByRole("link", { name: /ترمز/ }).first().click();
  await expect(page).toHaveURL(/\/categories\//);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ترمز");
  const data = await page.locator('script[type="application/ld+json"]').evaluateAll((all) => all.map((e) => JSON.parse(e.textContent!)["@type"]));
  expect(data.filter((t) => t === "BreadcrumbList")).toHaveLength(1);
  expect(await page.content()).not.toMatch(/"offers"|unit_price|list_price/);
});
