import { type Browser, expect, type Page, test } from "@playwright/test";
import { api, button, CASH, dialog, said, signIn, STAFF } from "./helpers";

/** PayStar is played by e2e/paystar-stub.mjs; see docs/TESTING.md. No real payment is made. */
const GATEWAY = "stub-gateway-0001", KEY = "stub-sign-key-0001";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
type Method = { code: string; is_enabled: boolean };
const shots = process.env.SHOTS;
const shot = (page: Page, name: string) => (shots ? page.screenshot({ path: `${shots}/${name}.png`, fullPage: true }) : Promise.resolve());

async function send(page: Page, method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, data?: object) {
  const token = (await page.context().cookies()).find((c) => c.name === "simorgh_csrf")!.value;
  const answer = await page.request.fetch(`/api/${path}`, { method, data, headers: { "X-CSRFToken": token } });
  expect(answer.ok(), `${method} ${path} → ${answer.status()} ${(await answer.text()).slice(0, 200)}`).toBeTruthy();
  return answer.status() === 204 ? null : answer.json();
}
/** An order that waits for payment. */
async function order(browser: Browser, customer: Page) {
  const products = await api<{ results: { id: number; price: object | null; min_order_quantity?: number }[] }>(customer, "portal/products/?in_stock=true&page_size=20&ordering=-id");
  const product = products.results.find((p) => p.price)!;
  const made = await send(customer, "POST", "portal/orders/", { items: [{ product: product.id, quantity: product.min_order_quantity ?? 1 }] });
  const sales = await signIn(browser, STAFF.sales);
  await send(sales, "POST", `admin/orders/${made.id}/approve/`, {});
  await sales.context().close();
  return made.id as number;
}

test.describe.configure({ mode: "serial" });
let before: Method[] = [], admin: Page, ready = false;
const card = { number: "", id: 0 };

test.beforeAll(async ({ browser }) => {
  ready = await fetch("http://127.0.0.1:8199/").then(() => true, () => false);
  admin = await signIn(browser, STAFF.admin);
  before = await api<Method[]>(admin, "admin/payment-methods/");
  const tail = String(Date.now() % 1e8).padStart(8, "0"), nine = `6037991${tail}`;
  const sum = [...nine].reduce((s, d, i) => { const n = Number(d) * (i % 2 ? 1 : 2); return s + (n > 9 ? n - 9 : n); }, 0);
  card.number = nine + ((10 - (sum % 10)) % 10);
});
test.afterAll(async () => {
  // Cards with payments stay as records, switched off; test cards nobody paid to are removed.
  for (const c of (await api<{ results: { id: number; holder_name: string }[] }>(admin, "admin/payment-cards/?page_size=100")).results.filter((c) => c.holder_name === "آزمون پرداخت")) {
    await send(admin, "PATCH", `admin/payment-cards/${c.id}/`, { is_active: false });
    await send(admin, "DELETE", `admin/payment-cards/${c.id}/`).catch(() => null);
  }
  for (const m of before) await send(admin, "PATCH", `admin/payment-methods/${m.code}/`, { is_enabled: m.is_enabled });
});

test("the preview of a card follows the keyboard, and a wrong number is refused", async () => {
  await admin.goto("/admin/payments/cards");
  await button(admin, "افزودن کارت").or(button(admin, "افزودن اولین کارت")).first().click();
  const preview = admin.locator("[data-preview]"), groups = card.number.replace(/(.{4})(?=.)/g, "$1 ");
  await admin.getByLabel("نام صاحب کارت").fill("آزمون پرداخت");
  await admin.getByLabel("شماره کارت").fill(card.number.slice(0, 15));
  await button(admin, "افزودن کارت").click();
  await expect(admin.getByLabel("شماره کارت")).toHaveAttribute("aria-invalid", "true");
  await admin.getByLabel("شماره کارت").fill([...card.number].map((d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]).join(""));
  await expect(admin.getByLabel("شماره کارت")).toHaveValue(groups);
  await expect(preview).toContainText("آزمون پرداخت");
  await expect(preview).toContainText("ملی");
  await expect(preview).toContainText(card.number.slice(-4));
  await admin.getByLabel("راهنمای پرداخت").fill("نام فروشگاه را در شرح واریز بنویسید.");
  await expect(preview).toContainText("شرح واریز");
  await shot(admin, "admin-card-desktop");
  await button(admin, "گوشی").click();
  await expect.poll(async () => (await preview.boundingBox())!.width).toBeLessThan(330);
  await shot(admin, "admin-card-mobile");
  await admin.getByLabel("حساب بانکی شرکت").click();
  await admin.locator("[role=listbox] [role=option]").first().click();
  await button(admin, "افزودن کارت").click();
  await said(admin, /کارت (اضافه|ذخیره) شد/);
  const cards = await api<{ results: { id: number; number: string }[] }>(admin, "admin/payment-cards/?page_size=100");
  card.id = cards.results.find((c) => c.number === card.number)!.id;
  await send(admin, "PATCH", "admin/payment-methods/card_to_card/", { is_enabled: true });
  await shot(admin, "admin-cards");
});

test("card to card: receipt, rejection with a reason, second receipt, approval", async ({ browser }) => {
  if (before.length) await send(admin, "PATCH", "admin/payment-methods/paystar/", { is_enabled: false });
  const customer = await signIn(browser, CASH), id = await order(browser, customer);
  await customer.goto(`/portal/orders/${id}`);
  await customer.getByRole("link", { name: "پرداخت سفارش" }).click();
  await customer.waitForURL(`**/portal/pay/${id}`);
  await expect(customer.getByRole("navigation", { name: "منوی پنل" })).toHaveCount(0);
  await expect(customer.getByRole("radio", { name: /کارت به کارت/ })).toBeChecked();
  await shot(customer, "pay-choose");
  const mine = customer.getByRole("radio", { name: new RegExp(card.number.slice(-4)) });
  if (await mine.count()) await mine.check();
  await button(customer, "دیدن کارت و پرداخت").click();
  await expect(customer.getByRole("heading", { name: "رسید واریز" })).toBeVisible();
  await button(customer, "فرستادن رسید").click();
  await expect(customer.getByText("تصویر رسید را انتخاب کنید یا شمارهٔ پیگیری را بنویسید.")).toBeVisible();
  await shot(customer, "pay-card");
  await customer.setViewportSize({ width: 375, height: 812 });
  await shot(customer, "pay-card-mobile");
  await customer.setViewportSize({ width: 1360, height: 900 });
  const review = async (track: string, name: "رد" | "تأیید") => {
    await customer.getByLabel("شمارهٔ پیگیری").fill(track);
    await customer.locator("input[type=file]").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
    await button(customer, "فرستادن رسید").click();
    await expect(customer.getByRole("heading", { level: 1 })).toHaveText("رسید شما رسید");
    expect((await api<{ payment_status: string }>(customer, `portal/orders/${id}/`)).payment_status).not.toBe("paid");
    const finance = await signIn(browser, STAFF.finance);
    await finance.goto("/admin/payments/transactions");
    await finance.getByRole("row", { name: track }).first().click();
    await expect(finance.getByAltText("رسید واریز مشتری")).toBeVisible();
    await shot(finance, "admin-review");
    await button(dialog(finance), name).click();
    if (name === "رد") await dialog(finance).getByLabel("دلیل رد").fill("مبلغ واریز کمتر است");
    await button(dialog(finance), name === "رد" ? "رد رسید" : "تأیید پرداخت").click();
    await said(finance, "انجام شد.");
    await finance.context().close();
  };
  const track = String(Date.now()).slice(-9);
  await review(`${track}1`, "رد");
  await customer.reload();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("رسید تأیید نشد");
  await expect(customer.getByText("مبلغ واریز کمتر است")).toBeVisible();
  await shot(customer, "pay-rejected");
  await customer.getByRole("link", { name: "پرداخت دوباره" }).click();
  await button(customer, "دیدن کارت و پرداخت").click();
  await review(`${track}2`, "تأیید");
  await customer.reload();
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("پرداخت انجام شد");
  expect((await api<{ payment_status: string }>(customer, `portal/orders/${id}/`)).payment_status).toBe("paid");
});

test("PayStar: settings, connection test, a canceled and a paid order", async ({ browser }) => {
  test.skip(!ready, "the PayStar stub is not running");
  await admin.goto("/admin/payments/paystar");
  await expect(admin.getByText("/api/public/pay/paystar/callback/")).toBeVisible();
  await admin.getByLabel("شناسهٔ درگاه").fill(GATEWAY);
  await admin.getByLabel("کلید امضا").fill(KEY);
  const account = admin.getByLabel("حساب بانکی تسویه");
  if (/انتخاب/.test(await account.innerText())) { await account.click(); await admin.locator("[role=listbox] [role=option]").first().click(); }
  if (!(await admin.getByRole("switch").isChecked())) await admin.getByRole("switch").click();
  await button(admin, "ذخیرهٔ تنظیمات").click();
  await said(admin, "ذخیره شد.");
  await admin.reload();
  await expect(admin.getByText("دیگر نمایش داده نمی‌شود")).toBeVisible();
  expect(await admin.content()).not.toContain(KEY);
  await button(admin, "آزمایش اتصال").click();
  await expect(admin.getByLabel("درست").first()).toBeVisible();
  await expect(admin.getByLabel("خطا", { exact: true })).toHaveCount(0);
  await shot(admin, "admin-paystar");
  await send(admin, "PATCH", "admin/payment-methods/card_to_card/", { is_enabled: false });

  const customer = await signIn(browser, CASH), id = await order(browser, customer);
  const pay = async (choice: string) => {
    await customer.goto(`/portal/pay/${id}`);
    await expect(customer.getByRole("radio", { name: /کارت به کارت/ })).toHaveCount(0);
    await button(customer, "رفتن به درگاه بانک").click();
    await button(customer, choice).click();
    await customer.waitForURL("**/portal/pay/result/**");
  };
  await pay("انصراف");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("پرداخت لغو شد");
  await shot(customer, "pay-canceled");
  await pay("پرداخت");
  await expect(customer.getByRole("heading", { level: 1 })).toHaveText("پرداخت انجام شد");
  await expect(customer.getByRole("button", { name: "کپی کد پیگیری" })).toBeVisible();
  await shot(customer, "pay-paid");
  expect((await api<{ payment_status: string }>(customer, `portal/orders/${id}/`)).payment_status).toBe("paid");
  await customer.goto(`/portal/pay/${id}`);
  await expect(customer.getByText("پرداخت این سفارش کامل است")).toBeVisible();
});

test("with no method switched on, the customer is told so and cannot pay", async ({ browser }) => {
  for (const m of before) await send(admin, "PATCH", `admin/payment-methods/${m.code}/`, { is_enabled: false });
  const customer = await signIn(browser, CASH), id = await order(browser, customer);
  await customer.goto(`/portal/pay/${id}`);
  await expect(customer.getByText("الان پرداخت آنلاین ممکن نیست")).toBeVisible();
  await expect(button(customer, "رفتن به درگاه بانک")).toHaveCount(0);
  await shot(customer, "pay-none");
});
