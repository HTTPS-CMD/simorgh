import { expect, test } from "@playwright/test";
import { api, button, dialog, nationalId, PASSWORD, said, signIn, STAFF } from "./helpers";

type Order = { id: number; number: string; status: string; payment_status: string; total: string };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

for (const [type, label, offset] of [["credit", "اعتباری", 0], ["cash", "نقدی", 1]] as const) {
  test(`${type}: registration, approval, order, payment, shipping, invoice`, async ({ browser }) => {
    const n = String((Date.now() % 1e8) + offset).padStart(8, "0"), mobile = `090${n}`, business = `آزمون سرتاسری ${n}`;

    // The applicant fills in the public form.
    const customer = await (await browser.newContext()).newPage();
    await customer.goto("/cooperate");
    await expect(customer.getByLabel(/نوع/)).toHaveCount(0); // the staff decides, not the applicant
    await customer.getByLabel("نام و نام خانوادگی").fill("کاربر آزمون");
    await customer.getByLabel("نام فروشگاه یا تعمیرگاه").fill(business);
    await customer.getByLabel("زمینهٔ فعالیت").fill("لوازم یدکی");
    await customer.getByRole("textbox", { name: "موبایل" }).fill(mobile);
    await customer.getByLabel("کد ملی").fill(nationalId(`1${n}`));
    await customer.getByLabel("استان").selectOption({ label: "تهران" });
    await customer.getByLabel("شهر").fill("تهران");
    await customer.getByLabel("نشانی").fill("خیابان نمونه");
    await customer.getByLabel("رمز عبور پنل").fill(PASSWORD);
    await customer.locator("fieldset input[type=file]").first().setInputFiles({ name: "card.png", mimeType: "image/png", buffer: PNG });
    await button(customer, "ثبت درخواست همکاری").click();
    await customer.waitForURL("**/portal/registration");
    // No prices before approval.
    expect((await customer.request.get("/api/portal/products/")).status()).toBe(403);

    // The sales manager approves it.
    const sales = await signIn(browser, STAFF.sales);
    await sales.goto("/admin/registrations");
    await sales.getByText(business).first().click();
    await button(sales, "تأیید و فعال‌سازی").click();
    await dialog(sales).getByLabel("نوع مشتری").selectOption({ label });
    await button(sales.locator("[role=dialog]") as never, "تأیید").click();
    await said(sales, "حساب مشتری فعال شد.");

    // The customer orders from the catalogue.
    await customer.goto("/portal/products");
    await button(customer, "افزودن به سبد").first().click();
    await said(customer, /به سبد اضافه شد/);
    await customer.goto("/portal/cart");
    await button(customer, "ثبت سفارش").click();
    await customer.waitForURL(/\/portal\/orders\/\d+$/);
    const id = customer.url().split("/").pop()!;
    const order = await api<Order>(customer, `portal/orders/${id}/`);
    expect(order.status).toBe("pending_review");

    await sales.goto(`/admin/orders/${id}`);
    await button(sales, "تأیید سفارش").click();
    await dialog(sales).getByLabel("هزینهٔ حمل").fill("50000");
    await button(sales.locator("[role=dialog]") as never, "تأیید سفارش").click();
    await said(sales, "سفارش تأیید شد.");
    const approved = await api<Order>(sales, `admin/orders/${id}/`);
    expect(approved.status).toBe("awaiting_payment");
    expect(Number(approved.total)).toBeGreaterThan(Number(order.total));

    // The customer reports the transfer with a receipt.
    await customer.reload();
    await button(customer, "ثبت واریز بانکی").first().click();
    await dialog(customer).getByLabel("حساب مقصد").selectOption({ index: 1 });
    await dialog(customer).getByLabel("شماره پیگیری").fill(n);
    await dialog(customer).locator("input[type=file]").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
    await dialog(customer).getByRole("button", { name: "ثبت پرداخت" }).click();
    await said(customer, /در انتظار تأیید مالی است/);

    // Finance approves it, and only then the order moves on.
    const finance = await signIn(browser, STAFF.finance);
    await finance.goto(`/admin/finance/payments`);
    await finance.getByRole("row", { name: n }).first().click();
    await button(finance.locator("[role=dialog]") as never, "تأیید").click();
    await dialog(finance).getByRole("button", { name: "تأیید", exact: true }).click();
    await said(finance, "انجام شد.");
    const paid = await api<Order>(sales, `admin/orders/${id}/`);
    expect(paid.payment_status).toBe("paid");
    expect(paid.status).toBe("preparing");

    for (const status of ["ready", "shipped", "delivered"]) {
      await sales.goto(`/admin/orders/${id}`);
      await sales.getByRole("button", { name: { ready: /آماده/, shipped: /ارسال|خروج/, delivered: /تحویل/ }[status] }).first().click();
      await dialog(sales).getByRole("button", { name: "ثبت", exact: true }).click();
      await said(sales, "وضعیت سفارش ثبت شد.");
      expect((await api<Order>(sales, `admin/orders/${id}/`)).status).toBe(status);
    }

    // The invoice is in the customer's panel, with a real PDF behind it.
    const invoices = await api<{ results: { id: number; document_type: string; order_number: string; total: string }[] }>(customer, "portal/invoices/?document_type=sales");
    const invoice = invoices.results.find((i) => i.order_number === order.number)!;
    expect(invoice.total).toBe(approved.total);
    await customer.goto(`/portal/invoices/${invoice.id}`);
    await said(customer, business);
    const pdf = await customer.request.get(`/api/portal/invoices/${invoice.id}/pdf/`);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });
}
