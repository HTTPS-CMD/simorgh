import { expect, type Page, test } from "@playwright/test";
import { button, CREDIT, PASSWORD, STAFF } from "./helpers";

const fa = (s: string) => [...s].map((d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)] ?? d).join("");
const ar = (s: string) => [...s].map((d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)] ?? d).join("");
const signIn = async (page: Page, mobile: string) => { await page.getByRole("textbox", { name: "موبایل" }).fill(mobile); await page.getByLabel("رمز عبور").first().fill(PASSWORD); await button(page, "ورود").click(); };

for (const path of ["/login", "/forgot-password", "/cooperate"])
  test(`${path} shows only the logo, linked to the home page, and one form`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(path);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    const logo = page.locator("header a"), box = (await logo.boundingBox())!;
    await expect(logo).toHaveAttribute("href", "/");
    expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2);
    await expect(page.locator("form")).toHaveCount(1);
    expect(errors).toEqual([]);
  });

test("Persian and Arabic digits sign in, and the asked page opens", async ({ page }) => {
  await page.goto("/admin/orders");
  await page.waitForURL(/\/login\?next=/);
  await page.getByRole("textbox", { name: "موبایل" }).fill(fa(STAFF.admin.slice(0, 5)) + ar(STAFF.admin.slice(5)));
  await expect(page.getByRole("textbox", { name: "موبایل" })).toHaveValue(STAFF.admin);
  await page.getByLabel("رمز عبور").first().fill(PASSWORD);
  await button(page, "ورود").click();
  await page.waitForURL(/\/admin\/orders$/);
});

test("an address of another site is never followed after sign-in", async ({ browser }) => {
  for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "/portal/../../evil", "javascript:alert(1)"]) {
    const page = await (await browser.newContext()).newPage();
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await signIn(page, CREDIT);
    await page.waitForURL(/\/portal/);
    expect(new URL(page.url()).host).toBe("localhost:3100");
    await page.context().close();
  }
});

test("password can be shown, and errors are announced next to the field", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("رمز عبور").first();
  await password.fill("abc");
  await button(page, "نمایش رمز").click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await button(page, "ورود").click();
  await expect(page.getByRole("textbox", { name: "موبایل" })).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "موبایل" })).toBeVisible();
});

test("too many attempts: the button waits as long as the server asks", async ({ page }) => {
  await page.route("**/api/auth/login/", (r) => r.fulfill({ status: 429, headers: { "Retry-After": "3" }, contentType: "application/json", body: '{"code":"throttled","message":"زیاد"}' }));
  await page.goto("/login");
  await signIn(page, CREDIT);
  await expect(page.getByText("تعداد تلاش‌ها زیاد شد.")).toBeVisible();
  await expect(button(page, "ورود")).toBeDisabled();
  await expect(button(page, "ورود")).toBeEnabled({ timeout: 6000 });
});

test("reset: the code can be pasted with its text, the next field gets the focus, then success", async ({ page }) => {
  let sent: Record<string, string> = {};
  await page.route("**/api/auth/password-reset/", (r) => r.fulfill({ status: 202, contentType: "application/json", body: "{}" }));
  let wrong = true;
  await page.route("**/api/auth/password-reset/confirm/", (r) => { sent = r.request().postDataJSON(); const bad = wrong; wrong = false; return bad ? r.fulfill({ status: 400, contentType: "application/json", body: '{"code":"invalid_code","message":"کد واردشده نادرست یا منقضی است."}' }) : r.fulfill({ status: 200, contentType: "application/json", body: "{}" }); });
  await page.goto("/login?next=/portal/orders");
  await page.getByRole("link", { name: "فراموشی رمز" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("بازیابی رمز عبور");
  await page.getByRole("textbox", { name: "موبایل" }).fill(CREDIT);
  await button(page, "فرستادن کد").click();
  const code = page.getByLabel("کد تأیید");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("autocomplete", "one-time-code");
  await expect(page.getByText("ارسال دوباره تا")).toBeVisible();
  await page.evaluate(() => { const field = document.activeElement as HTMLInputElement, data = new DataTransfer(); data.setData("text", "کد: ۱۲۳۴۵۶"); field.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true })); });
  await code.fill("کد: ۱۲۳۴۵۶");
  await expect(code).toHaveValue("123456");
  await expect(page.getByLabel("رمز تازه")).toBeFocused();
  await page.getByLabel("رمز تازه").fill("تازه-pass-۱۲۳");
  await button(page, "ثبت رمز تازه").click();
  await expect(page.getByRole("alert").filter({ hasText: "کد واردشده نادرست" })).toBeVisible();
  await expect(code).toBeFocused();
  await button(page, "ثبت رمز تازه").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("رمز تازه ثبت شد");
  expect(sent).toMatchObject({ mobile: CREDIT, code: "123456", new_password: "تازه-pass-123" });
  await expect(page.getByRole("link", { name: "رفتن به صفحهٔ ورود" })).toHaveAttribute("href", "/login?next=%2Fportal%2Forders");
});

test("what is typed before the scripts arrive is kept", async ({ page }) => {
  await page.route("**/*.js", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
  await page.goto("/login", { waitUntil: "commit" });
  const mobile = page.getByRole("textbox", { name: "موبایل" });
  await mobile.fill(CREDIT);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("رمز عبور").first().fill(PASSWORD);
  await expect(mobile).toHaveValue(CREDIT);
  await button(page, "ورود").click();
  await page.waitForURL(/\/portal/);
});
