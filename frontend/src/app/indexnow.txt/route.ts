import { getSeo } from "@/lib/seo";

export async function GET() {
  const key = (await getSeo())?.indexnow_key;
  return new Response(key || "Not found", { status: key ? 200 : 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
