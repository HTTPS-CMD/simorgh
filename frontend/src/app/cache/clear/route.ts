import { revalidatePath, revalidateTag } from "next/cache";
import { BACKEND, INTERNAL, PUBLIC_TAG } from "@/lib/api/server";

/** Other copies of this server, comma separated: each keeps its own cache in memory. */
const PEERS = (process.env.CACHE_PEERS ?? "").split(",").map((p) => p.trim()).filter(Boolean);

/** Empties everything the site keeps. Django decides whether this person may do it, and writes the audit log. */
export async function POST(request: Request) {
  const headers: Record<string, string> = { ...INTERNAL, "Content-Type": "application/json" };
  for (const name of ["cookie", "x-csrftoken", "origin", "referer"]) { const value = request.headers.get(name); if (value) headers[name] = value; }
  const body = await request.text();
  const answer = await fetch(`${BACKEND}/api/admin/cache/clear/`, { method: "POST", headers, body: body || "{}", cache: "no-store" }).catch(() => null);
  if (!answer) return Response.json({ code: "network", message: "ارتباط با سرور برقرار نشد." }, { status: 502 });
  if (answer.ok) {
    revalidateTag(PUBLIC_TAG, { expire: 0 });
    revalidatePath("/", "layout");
    (globalThis as { simorghRedirects?: unknown }).simorghRedirects = undefined;
    if (!request.headers.has("x-cache-peer")) {
      await Promise.all(PEERS.map((peer) => fetch(`${peer}/cache/clear`, { method: "POST", headers: { ...headers, "x-cache-peer": "1" }, body: '{"auto":true}', signal: AbortSignal.timeout(3000) }).catch(() => null)));
    }
  }
  return new Response(await answer.text(), { status: answer.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
