import { publicApi } from "@/lib/api/server";
import { absolute, getSeo } from "@/lib/seo";

const escape = (text: string) => text.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET() {
  const [seo, rows] = await Promise.all([getSeo(), publicApi<{ path: string; updated: string | null; images: string[] }[]>("seo/sitemap/")]);
  if (!seo?.sitemap || !rows) return new Response("Not found", { status: 404 });
  const urls = rows.map((r) => `<url><loc>${escape(absolute(r.path))}</loc>${r.updated ? `<lastmod>${r.updated.slice(0, 10)}</lastmod>` : ""}${r.images.map((i) => `<image:image><image:loc>${escape(absolute(i))}</image:loc></image:image>`).join("")}</url>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>\n`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
