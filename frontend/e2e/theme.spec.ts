import { expect, type Page, test } from "@playwright/test";
import { api, button, said, signIn, STAFF } from "./helpers";

const color = (page: Page, selector: string, property: string) => page.locator(selector).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property);

type Groups = { groups: { items: { key: string; value: string }[] }[] };
const put = async (page: Page, data: Record<string, string>) => {
  const token = (await page.context().cookies()).find((c) => c.name === "simorgh_csrf")!.value, headers = { "X-CSRFToken": token, Origin: new URL(page.url()).origin };
  expect((await page.request.patch("/api/admin/theme/", { headers, data })).ok()).toBe(true);
  expect((await page.request.post("/cache/clear", { headers, data: { auto: true } })).ok()).toBe(true);
};
// Colours somebody already chose are put back afterwards, also when the test fails.
let admin: Page, before: Record<string, string>;
test.beforeEach(async ({ browser }) => {
  admin = await signIn(browser, STAFF.admin);
  before = Object.fromEntries((await api<Groups>(admin, "admin/theme/")).groups.flatMap((g) => g.items).map((i) => [i.key, i.value]));
  await put(admin, Object.fromEntries(Object.keys(before).map((k) => [k, ""])));
});
test.afterEach(() => put(admin, before));

test("colour codes from the panel repaint the site, and the original ones come back", async ({ page }) => {
  await admin.goto("/admin/theme");
  const field = (label: string) => admin.getByRole("textbox", { name: label, exact: true });
  await field("رنگ اصلی برند").fill("0b5d3b");
  await field("دکمهٔ اصلی").fill("#FC0");
  await field("زمینهٔ پابرگ").fill("12345");
  await expect(admin.getByText("کد رنگ شش رقم دارد")).toBeVisible();
  await expect(button(admin, "ذخیرهٔ رنگ‌ها")).toBeDisabled();
  await field("زمینهٔ پابرگ").fill("#222222");
  // A pale text on a pale ground is pointed out before it is saved.
  await field("متن کم‌رنگ").fill("#dddddd");
  await expect(admin.getByText("این رنگ‌ها کنار هم خوب دیده نمی‌شوند")).toBeVisible();
  await admin.getByRole("button", { name: "برگرداندن متن کم‌رنگ" }).click();
  await expect(admin.getByText("این رنگ‌ها کنار هم خوب دیده نمی‌شوند")).toHaveCount(0);
  await button(admin, "ذخیرهٔ رنگ‌ها").click();
  await said(admin, "رنگ‌ها ذخیره شد");
  await expect.poll(() => color(admin, "aside", "background-color")).toBe("rgb(11, 93, 59)");
  await page.goto("/");
  expect(await color(page, "footer", "background-color")).toBe("rgb(34, 34, 34)");
  expect(await color(page, "main .area-blue", "background-color")).toBe("rgb(11, 93, 59)");
  expect(await color(page, "header a[href='/cooperate']", "background-color")).toBe("rgb(255, 204, 0)");
  await button(admin, "رنگ‌های اولیه").click();
  await button(admin, "ذخیرهٔ رنگ‌ها").click();
  await expect.poll(() => color(admin, "aside", "background-color")).toBe("rgb(2, 12, 121)");
  expect(await (await page.request.get("/theme.css")).text()).toBe("");
});
