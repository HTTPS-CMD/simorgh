"use client";
import { ApiError, csrfToken } from "./api/client";

/** Empties the cache of the public site. Written to the activity log; saves refresh it quietly by themselves. */
export async function clearSiteCache() {
  const response = await fetch("/cache/clear", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRFToken": await csrfToken() }, body: "{}" });
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  throw new ApiError(response.status, data?.code ?? "error", data?.message ?? "کش پاک نشد. دوباره تلاش کنید.");
}
