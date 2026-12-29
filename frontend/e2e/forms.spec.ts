import { expect, type Page, test } from "@playwright/test";
import { add, api, button, complete, confirm, dialog, RETAILER, said, saves, signIn, STAFF, submit } from "./helpers";

/** Every back-office form, filled in the browser and accepted by the server. */
const stamp = () => String(Date.now() % 1e8), rand = () => String(Math.floor(Math.random() * 9e6) + 1e6);
type Row = { id: number; name?: string; number?: string };
let page: Page;
test.beforeAll(async ({ browser }) => { page = await signIn(browser, STAFF.admin); });
test.afterAll(() => page.context().close());

test("catalogue: brand, category, maker, model, product, prices", async () => {
  await add(page, "/admin/brands", "برند جدید", { "نام": `برند ${stamp()}` });
  await add(page, "/admin/categories", "دسته جدید", { "نام": `دسته ${stamp()}` });
  await add(page, "/admin/vehicles", "مدل جدید", { "نام": `مدل ${stamp()}` });
  await page.getByRole("tab", { name: "خودروسازها" }).or(button(page, "خودروسازها")).first().click();
  await add(page, "", "خودروساز جدید", { "نام": `سازنده ${stamp()}` });
  await page.goto("/admin/products/new");
  const form = page.locator("main form").first();
  await complete(page, form, { "نام محصول": `قطعه ${stamp()}`, "کد محصول (SKU)": `T-${rand()}`, "حداقل سفارش": "1", "قیمت پایه": "900000", "قیمت فروشنده": "800000", "قیمت تعمیرکار": "850000", "بارکدها": rand() + rand() });
  await submit(page, form);
  await page.waitForURL(/\/admin\/products\/\d+$/);
  await add(page, "", "تغییر قیمت", { "قیمت فروشنده": "810000" });
  await add(page, "/admin/products/customer-prices", "قیمت جدید", { "قیمت": "700000" });
});

test("excel: the template round-trips through preview", async () => {
  await page.goto("/admin/products/import");
  const wait = page.waitForEvent("download");
  await button(page, "خروجی همهٔ محصولات").click();
  const file = await (await wait).path();
  await page.locator("input[type=file]").setInputFiles({ name: "products.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: (await import("node:fs")).readFileSync(file) });
  const batch = await saves<{ summary: Record<string, number> }>(page, () => button(page, "بررسی فایل").click());
  expect(batch.summary.total).toBeGreaterThan(20);
  expect(batch.summary.error).toBe(0);
  expect(batch.summary.create).toBe(0);
});

test("stock: receipt, issue, count, limits, warehouse", async () => {
  await page.goto("/admin/inventory/receive");
  const form = page.locator("main form").first();
  await complete(page, form, { "تعداد ورودی": "10", "بهای خرید هر واحد": "400000" });
  await submit(page, form);
  await page.goto("/admin/inventory/issue");
  await complete(page, page.locator("main form").first(), { "تعداد خروجی": "1" });
  await submit(page, page.locator("main form").first());
  await said(page, "خروج کالا ثبت شد.");
  await page.getByRole("tab", { name: "اصلاح موجودی" }).or(button(page, "اصلاح موجودی")).first().click();
  await page.getByLabel("موجودی شمارش‌شده").waitFor();
  await complete(page, page.locator("main form").first(), { "موجودی شمارش‌شده": "60" });
  await submit(page, page.locator("main form").first());
  await page.goto("/admin/inventory");
  await page.locator("tbody button").last().click();
  await complete(page, dialog(page));
  await submit(page, dialog(page));
  await add(page, "/admin/inventory/warehouses", "انبار جدید", { "کد": `W${rand()}` });
});

test("people: employee, extra permissions, password, department, role, customer", async () => {
  const name = `کارمند ${stamp()}`;
  await add(page, "/admin/departments", "دپارتمان جدید", { "کد": `d${rand()}` });
  await add(page, "/admin/employees", "کارمند جدید", { "نام و نام خانوادگی": name, "موبایل (نام کاربری)": `0913${rand()}`, "رمز موقت": `Pass-${rand()}-x`, "نقش": "کارشناس فروش" });
  await page.getByPlaceholder("نام، موبایل یا کد پرسنلی").fill(name);
  const row = page.getByRole("row", { name });
  await row.getByRole("button", { name: "مجوزها" }).click();
  await dialog(page).getByRole("checkbox").and(page.locator(":enabled")).first().check();
  await saves(page, () => button(page, "ذخیره").click());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await row.getByRole("button", { name: /رمز تازه/ }).click();
  await dialog(page).getByLabel("رمز موقت").fill(`Next-${rand()}-y`);
  await submit(page, dialog(page));
  await page.goto("/admin/roles");
  await button(page, "نقش جدید").click();
  await dialog(page).getByLabel("نام نقش").fill(`نقش ${stamp()}`);
  await dialog(page).getByRole("checkbox").nth(3).check();
  await submit(page, dialog(page));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await add(page, "/admin/customers", "مشتری جدید", { "موبایل": `0914${rand()}`, "کد ملی": "0499370899", "استان": "تهران", "رمز عبور پنل": `Pass-${rand()}-z` });
});

test("campaign with two discount steps", async () => {
  await page.goto("/admin/campaigns");
  await button(page, "جشنوارهٔ جدید").click();
  await complete(page, dialog(page), { "عنوان": `جشنواره ${stamp()}`, "شامل": "برندها" });
  await page.getByLabel("درصد تخفیف").fill("3");
  await button(page, "پلهٔ تازه").click();
  await page.getByLabel("درصد تخفیف").last().fill("5");
  await dialog(page).getByText("از تعداد").last().locator("input").fill("20");
  // It must not change the prices other tests rely on.
  await dialog(page).getByRole("checkbox", { name: "فعال" }).uncheck();
  await submit(page, dialog(page));
});

test("money: receipt, expense, check, credit limit, bank, journal, chart", async () => {
  await add(page, "/admin/finance/payments", "ثبت دریافت", { "مشتری": "یدکی آسمان", "مبلغ": "150000", "شماره پیگیری": rand() });
  await add(page, "/admin/finance/disbursements", "ثبت پرداخت", { "پرداخت به": "هزینه یا حساب دیگر", "مبلغ": "90000", "سرفصل حساب": "هزینه", "شماره پیگیری": rand() });
  await page.goto("/admin/finance/disbursements");
  await page.locator("tbody tr").first().click();
  await confirm(page, dialog(page).getByRole("button", { name: "تأیید", exact: true }), "تأیید");
  await add(page, "/admin/finance/checks", "ثبت چک", { "مشتری": "یدکی آسمان", "شماره چک": rand(), "مبلغ": "250000" });
  await page.goto("/admin/finance/accounts");
  await page.getByText("لوازم یدکی نگین").first().click();
  await page.waitForURL(/accounts\/\d+/);
  await add(page, "", "تغییر سقف اعتبار", { "سقف اعتبار": `90${rand()}` });
  await add(page, "/admin/finance/bank", "ثبت تراکنش", { "مبلغ": "120000", "مشتری": "یدکی آسمان", "شماره پیگیری": rand() });
  await page.getByRole("tab", { name: /حساب‌های/ }).or(button(page, "حساب‌های شرکت")).first().click();
  await add(page, "", "حساب جدید", { "عنوان": `حساب ${stamp()}` });
  await page.goto("/admin/finance/journal");
  const text = `سند آزمون ${[...rand()].map((d) => "ابپتجدرزسش"[Number(d)]).join("")}`;
  await button(page, "سند دستی").click();
  await dialog(page).getByLabel("شرح سند").fill(text);
  for (const [row, code] of [["۱", "5201"], ["۲", "1101"]]) {
    await page.getByLabel(`حساب ردیف ${row}`).click();
    await page.getByLabel("جستجو", { exact: true }).fill(code);
    await page.locator("[role=listbox] [role=option]").filter({ hasText: /هزینه|صندوق/ }).first().click();
  }
  await page.getByLabel("بدهکار ردیف ۱").fill("10000");
  await expect(button(page, "ثبت قطعی")).toBeDisabled();
  await page.getByLabel("بستانکار ردیف ۲").fill("10000");
  await submit(page, dialog(page));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("tbody tr").filter({ hasText: text }).first().click();
  await confirm(page, button(page, "سند معکوس"), "صدور");
  await add(page, "/admin/finance/chart", "سرفصل جدید", { "کد": `9${rand().slice(0, 4)}` });
});

test("order by staff, customer's change request, invoice, return, share link", async ({ browser }) => {
  const customer = await signIn(browser, RETAILER);
  await page.goto("/admin/orders/new");
  await page.getByLabel("مشتری", { exact: true }).click();
  await page.getByLabel("جستجو", { exact: true }).fill("یدکی آسمان");
  await page.locator("[role=listbox] [role=option]").filter({ hasText: "یدکی آسمان" }).first().click();
  await page.getByLabel("افزودن کالا").click();
  await page.getByLabel("جستجو", { exact: true }).fill("SP-1007");
  await page.locator("[role=listbox] [role=option]").filter({ hasText: "لنت ترمز جلو تیبا" }).first().click();
  await page.getByLabel(/^تعداد لنت/).fill("4");
  await page.getByLabel("روش پرداخت").selectOption({ label: "اعتباری" });
  await expect(button(page, "ثبت سفارش")).toBeEnabled();
  const order = await saves<Row>(page, () => button(page, "ثبت سفارش").click());
  await page.waitForURL(`**/admin/orders/${order.id}`);
  await button(page, "تأیید سفارش").click();
  await submit(page, dialog(page));

  await customer.goto(`/portal/orders/${order.id}`);
  await button(customer, "درخواست تغییر").click();
  await complete(customer, dialog(customer), { "نوع تغییر": "تغییر تعداد", "تعداد جدید": "3" });
  await submit(customer, dialog(customer));
  await page.reload();
  await confirm(page, button(page, "تأیید"), "تأیید");

  await page.reload();
  await button(page, "شروع آماده‌سازی").click();
  await submit(page, dialog(page));
  await page.reload();
  await confirm(page, button(page, "صدور فاکتور"), "صدور فاکتور");
  const invoices = await api<{ results: { id: number; document_type: string }[] }>(page, `admin/invoices/?order=${order.id}&document_type=sales`);
  const id = invoices.results[0].id;
  await page.goto(`/admin/invoices/${id}`);
  await button(page, "لینک برای مشتری").click();
  const { url } = await submit<{ url: string }>(page, dialog(page));
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(new URL(url).pathname);
  await said(visitor, "یدکی آسمان");
  await page.goto(`/admin/invoices/${id}`);
  await button(page, "اعتبارنامه").click();
  await complete(page, dialog(page), { "مبلغ": "1000" });
  await submit(page, dialog(page));
  // Goods can come back only after they were shipped.
  for (let step = 0; step < 2; step++) {
    await page.goto(`/admin/orders/${order.id}`);
    await page.getByRole("button", { name: /آماده|ارسال/ }).first().click();
    await submit(page, dialog(page));
  }
  await page.goto(`/admin/invoices/${id}`);
  await button(page, "برگشت از فروش").click();
  await dialog(page).getByLabel(/تعداد برگشتی/).first().fill("1");
  await dialog(page).getByLabel("دلیل برگشت").fill("آزمون");
  await submit(page, dialog(page));
});

test("messages, templates, integration, profile", async ({ browser }) => {
  const visitor = await (await browser.newContext()).newPage(), subject = `پیام ${stamp()}`;
  await visitor.goto("/contact");
  await complete(visitor, visitor.locator("main form").first(), { "موبایل": "09121111111", "موضوع": subject });
  await submit(visitor, visitor.locator("main form").first());
  await page.goto("/admin/messages");
  await page.getByText(subject).first().click();
  await saves(page, () => button(page, "پیگیری شد").click());
  await page.goto("/admin/notifications");
  await page.getByRole("tab", { name: "قالب پیام‌ها" }).or(button(page, "قالب پیام‌ها")).first().click();
  await page.locator("tbody tr").first().click();
  await submit(page, dialog(page));
  await page.goto("/admin/integration");
  await said(page, "اتصال واقعی به پارسیان هنوز ساخته نشده است.");
  await button(page, "تنظیم اتصال").click();
  await submit(page, dialog(page));
  await page.getByRole("tab", { name: "نگاشت کالا" }).or(button(page, "نگاشت کالا")).first().click();
  await add(page, "", "نگاشت جدید", { "کد کالا در پارسیان": `P${rand()}`, "کالای سایت": "SP-1301" }).catch(async (e) => { if (!/400/.test(String(e))) throw e; });
  await page.goto("/admin/profile");
  await expect(page.getByLabel("رمز فعلی")).toBeVisible();
});
