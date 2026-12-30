import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { api, button, CASH, said, signIn, STAFF } from "./helpers";

type Brand = { id: number; name: string; slug: string; is_active: boolean; in_price_menu: boolean };

test("a supplier's list becomes the price list of its brand, in both menus", async ({ browser, request }) => {
  const admin = await signIn(browser, STAFF.admin);
  await admin.goto("/admin/products/import");
  await admin.locator("input[type=file]").setInputFiles(join(process.cwd(), "e2e/fixtures/price-list.xlsx"));
  await button(admin, "بررسی فایل").click();
  await said(admin, "قطعه آزمون 990001");
  await expect(admin.getByRole("row").filter({ hasText: "990001" }).first()).toContainText("۱٬۲۵۰٬۰۰۰ تومان");
  await button(admin, "ثبت در سامانه").click();
  await admin.getByRole("alertdialog").or(admin.getByRole("dialog")).getByRole("button", { name: "ثبت", exact: true }).click();
  await said(admin, "محصول‌ها ثبت شدند.");

  const brand = (await api<{ results: Brand[] }>(admin, `admin/brands/?search=${encodeURIComponent("آزمون 990001")}`)).results[0];
  const csrf = (await admin.context().cookies()).find((c) => c.name.includes("csrf"))!.value;
  const patch = (data: object, kind = "brands", id = brand.id) => admin.request.patch(`/api/admin/${kind}/${id}/`, { headers: { "X-CSRFToken": csrf, Origin: new URL(admin.url()).origin, Referer: admin.url() }, data });
  expect((await patch({ is_active: true, in_price_menu: false })).ok()).toBe(true);
  for (const p of (await api<{ results: { id: number }[] }>(admin, `admin/products/?brand=${brand.id}`)).results) expect((await patch({ status: "active" }, "products", p.id)).ok()).toBe(true);

  await admin.goto(`/admin/price-lists/${brand.id}`);
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(`لیست قیمت ${brand.name}`);
  await button(admin, "افزودن به منو").click();
  await expect(button(admin, "برداشتن از منو")).toBeVisible();

  const customer = await signIn(browser, CASH);
  await customer.goto("/portal/price-lists");
  await customer.getByLabel("جستجوی برند").fill("ازمون ۹۹۰۰۰۱");
  await customer.getByRole("link", { name: `لیست قیمت ${brand.name}` }).click();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText(`لیست قیمت ${brand.name}`);
  const row = (name: string) => customer.getByRole("row").filter({ hasText: name });
  await expect(row("990001")).toContainText("۱٬۲۵۰٬۰۰۰");
  await expect(row("990002")).toContainText("قیمت تعیین نشده");
  await expect(row("990003")).toContainText("ناموجود");
  await row("990001").getByRole("button", { name: "افزودن به سبد" }).click();
  await expect(row("990001").getByRole("button", { name: "یکی بیشتر" })).toBeEnabled();
  await customer.getByRole("navigation", { name: "منوی پنل" }).getByRole("button", { name: "لیست قیمت" }).click();
  await expect(customer.getByRole("menuitem", { name: `لیست قیمت ${brand.name}` })).toBeVisible();
  await customer.keyboard.press("Escape");
  const down = customer.waitForEvent("download");
  await button(customer, "خروجی اکسل").click();
  expect(await (await down).path()).toBeTruthy();
  await row("990001").getByRole("button", { name: "یکی کمتر" }).click();
  await expect(row("990001").getByRole("button", { name: "افزودن به سبد" })).toBeVisible();

  const guest = await (await request.get(`/api/public/products/?brand=${brand.id}`)).text();
  expect(guest).toContain("990001");
  expect(guest).not.toMatch(/"price"|"supply"|12500000/);
  await patch({ in_price_menu: false });
});
