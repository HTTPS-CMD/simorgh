import { expect, test } from "@playwright/test";
import { api, button, dialog, RETAILER, said, signIn, STAFF, TECHNICIAN } from "./helpers";

test("visitors are sent to sign in, and wrong passwords are refused", async ({ page }) => {
  await page.goto("/admin/orders");
  await page.waitForURL(/\/login/);
  await page.getByRole("textbox", { name: "موبایل" }).fill(RETAILER);
  await page.getByLabel("رمز عبور").first().fill("not-the-password-1");
  await button(page, "ورود").click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ }).or(page.locator("[data-sonner-toast]")).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("customers stay in their own panel and see one price", async ({ browser }) => {
  const [retailer, technician] = [await signIn(browser, RETAILER), await signIn(browser, TECHNICIAN)];
  for (const page of [retailer, technician]) {
    await page.goto("/admin/orders");
    await expect(page).not.toHaveURL(/\/admin\/orders/);
    expect((await page.request.get("/api/admin/orders/")).status()).toBe(403);
  }
  expect((await technician.request.get("/api/portal/finance/")).status()).toBe(403);
  const mine = await api<{ results: { id: number }[] }>(retailer, "portal/orders/");
  expect((await technician.request.get(`/api/portal/orders/${mine.results[0].id}/`)).status()).toBe(404);
  const text = await (await retailer.request.get("/api/portal/products/")).text();
  expect(text).not.toMatch(/technician_price|base_price|cost/);
});

test("a sales employee has no finance menu and no finance pages", async ({ browser }) => {
  const page = await signIn(browser, STAFF.salesEmployee);
  await expect(page.getByRole("link", { name: "سفارشات" }).or(page.getByRole("button", { name: /سفارشات/ })).first()).toBeVisible();
  await expect(page.getByText("نقش‌ها و مجوزها")).toHaveCount(0);
  await page.goto("/admin/finance/bank");
  await expect(page.getByRole("table")).toHaveCount(0);
  expect((await page.request.get("/api/admin/bank-transactions/")).status()).toBe(403);
});

test("a manager creates a brand, edits a setting and exports a report", async ({ browser }) => {
  const page = await signIn(browser, STAFF.admin), name = `برند آزمون ${Date.now() % 1e6}`;
  await page.goto("/admin/brands");
  await page.getByRole("button", { name: /جدید/ }).click();
  await dialog(page).getByLabel("نام", { exact: false }).first().fill(name);
  await dialog(page).locator("button[type=submit]").click();
  await page.getByRole("searchbox").or(page.getByPlaceholder(/نام/)).first().fill(name);
  await said(page, name);
  await page.goto("/admin/settings");
  const field = page.getByLabel("ساعات کاری");
  const before = await field.inputValue();
  await field.fill("شنبه تا چهارشنبه، آزمون");
  await button(page, "ذخیرهٔ تنظیمات").click();
  await said(page, "تنظیمات ذخیره شد.");
  await page.reload();
  await expect(field).toHaveValue("شنبه تا چهارشنبه، آزمون");
  await field.fill(before);
  await button(page, "ذخیرهٔ تنظیمات").click();
  await said(page, "تنظیمات ذخیره شد.");
  await page.goto("/admin/reports/sales-daily");
  const wait = page.waitForEvent("download");
  await button(page, "اکسل").click();
  expect((await wait).suggestedFilename()).toMatch(/\.xlsx$/);
});

test("quick order takes a part code and a quantity", async ({ browser }) => {
  const page = await signIn(browser, RETAILER);
  const { results } = await api<{ results: { sku: string; available_quantity: number; min_order_quantity: number }[] }>(page, "portal/products/?in_stock=true");
  const part = results.find((p) => p.available_quantity > 5 && p.min_order_quantity <= 2)!;
  await page.goto("/portal/quick-order");
  await page.getByLabel("کد، بارکد یا نام قطعه").fill(part.sku);
  await page.getByLabel("تعداد", { exact: true }).fill("2");
  await page.getByLabel("تعداد", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: /^حذف / })).toHaveCount(1);
  await expect(page.getByLabel("کد، بارکد یا نام قطعه")).toBeFocused();
});
