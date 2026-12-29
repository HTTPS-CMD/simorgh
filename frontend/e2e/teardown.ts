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
  await api.dispose();
}
