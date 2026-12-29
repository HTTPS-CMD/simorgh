import { createHash } from "node:crypto";
import { getTheme } from "@/lib/api/server";
import { themeCss } from "@/lib/theme";

/** The chosen colours. Browsers ask every time but get an empty 304 while nothing has changed. */
export async function GET(request: Request) {
  const css = themeCss(await getTheme()), etag = `"${createHash("sha1").update(css).digest("base64url")}"`;
  const headers = { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-cache", ETag: etag };
  return request.headers.get("if-none-match")?.includes(etag) ? new Response(null, { status: 304, headers }) : new Response(css, { headers });
}
