import { getSettings, getTheme } from "@/lib/api/server";
import { palette } from "@/lib/theme";

/** What the phone needs to install the site as an app. It opens on the sign-in page, which sends a signed-in user on to their panel. */
export async function GET() {
  const [settings, theme] = await Promise.all([getSettings(), getTheme()]), c = palette(theme), name = settings["company.name"];
  const icon = (size: string, purpose: string) => ({ src: `/app-icon/${size}`, sizes: `${size.replace("mask-", "")}x${size.replace("mask-", "")}`, type: "image/png", purpose });
  return Response.json({
    id: "/", name, short_name: name.split(" ").slice(-2).join(" "), description: "قیمت همکاری، سفارش قطعه و حساب شما",
    lang: "fa", dir: "rtl", start_url: "/login", scope: "/", display: "standalone", orientation: "any", background_color: c.page, theme_color: c.side,
    icons: [icon("192", "any"), icon("512", "any"), icon("mask-512", "maskable")],
    shortcuts: [{ name: "سفارش سریع", url: "/portal/quick-order" }, { name: "سفارش‌ها", url: "/portal/orders" }],
  }, { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "no-cache" } });
}
