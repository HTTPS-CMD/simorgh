import { getSeo, SITE_URL } from "@/lib/seo";

export async function GET() {
  const seo = await getSeo();
  const lines = seo?.blocked
    ? ["User-agent: *", "Disallow: /"]
    : ["User-agent: *", "Allow: /api/files/", "Disallow: /api/", "Disallow: /admin", "Disallow: /portal", "Disallow: /cache/", "Disallow: /d/", ...(seo?.robots_extra ? ["", seo.robots_extra] : []), ...(seo?.sitemap ? ["", `Sitemap: ${SITE_URL}/sitemap.xml`] : [])];
  return new Response(`${lines.join("\n")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
