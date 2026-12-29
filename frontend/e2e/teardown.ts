import { type FullConfig, request } from "@playwright/test";
import { PASSWORD, STAFF } from "./helpers";

/** Takes the catalogue records the tests made out of the site. They stay in the database, inactive, because documents may refer to them. */
export default async function teardown(config: FullConfig) {
  const api = await request.newContext({ baseURL: config.projects[0].use.baseURL });
  await api.get("/api/auth/session/");
  const headers = async () => ({ "X-CSRFToken": (await api.storageState()).cookies.find((c) => c.name === "simorgh_csrf")?.value ?? "" });
  await api.post("/api/auth/login/", { headers: await headers(), data: { mobile: STAFF.admin, password: PASSWORD } });
  const made = /^(برند|دسته|مدل|سازنده|قطعه)( آزمون)? \d{4,}$|^آزمون \d{4,}$/;
  for (const kind of ["products", "vehicles", "manufacturers", "categories", "brands"]) {
    const list = await api.get(`/api/admin/${kind}/?page_size=100&ordering=-id`);
    if (!list.ok()) throw new Error(`teardown: ${kind} → ${list.status()}`);
    for (const row of ((await list.json()) as { results: { id: number; name: string; is_active?: boolean; status?: string }[] }).results)
      if (row.is_active !== false && row.status !== "inactive" && made.test(row.name)) {
        const done = await api.patch(`/api/admin/${kind}/${row.id}/`, { headers: await headers(), data: kind === "products" ? { status: "inactive" } : { is_active: false } });
        if (!done.ok()) throw new Error(`teardown: ${kind}/${row.id} → ${done.status()} ${(await done.text()).slice(0, 200)}`);
      }
  }
  // Announcements and redirects belong to no document, so the test ones are removed.
  for (const [path, field, pattern] of [["notices", "text", /^اعلان \d{4,}$/], ["seo/redirects", "source", /^\/old-\d{4,}$/], ["seo/missing", "path", /^\/old-\d{4,}$/]] as const) {
    const list = await api.get(`/api/admin/${path}/?page_size=100`);
    for (const row of ((await list.json()) as { results: ({ id: number } & Record<string, string>)[] }).results) if (pattern.test(row[field])) await api.delete(`/api/admin/${path}/${row.id}/`, { headers: await headers() });
  }
  await api.post("/cache/clear", { headers: await headers(), data: { auto: true } });
  await api.dispose();
}
