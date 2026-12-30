export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, unknown> = {},
    /** Seconds to wait after too many attempts. */
    public retryAfter = 0,
  ) {
    super(message);
  }
}

export type Params = Record<string, string | number | boolean | null | undefined>;

export function withParams(path: string, params?: Params) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  const text = query.toString();
  return `/api/${path}${text ? `?${text}` : ""}`;
}

const readCookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";

export async function csrfToken() {
  if (!readCookie("simorgh_csrf")) await fetch("/api/auth/session/", { credentials: "same-origin" });
  return readCookie("simorgh_csrf");
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; params?: Params; idempotencyKey?: string; signal?: AbortSignal };

export async function api<T = unknown>(path: string, { method = "GET", body, params, idempotencyKey, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") headers["X-CSRFToken"] = await csrfToken();
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(withParams(path, params), {
      method, headers, signal, credentials: "same-origin", body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "network", "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.");
  }
  if (response.ok) await refreshSite(path, method);
  if (response.status === 204) return undefined as T;
  const isJson = response.headers.get("content-type")?.includes("json");
  const data = isJson ? await response.json() : null;
  if (!response.ok) {
    throw new ApiError(response.status, data?.code ?? "error", data?.message ?? "سرور پاسخ معتبری نداد. کمی بعد دوباره تلاش کنید.", data?.fields ?? {}, Number(response.headers.get("retry-after")) || 0);
  }
  return data as T;
}

/** Records that the public site shows. Saving one refreshes the site's cache at once, so the change is there on the next visit. */
const ON_SITE = /^admin\/(banners|notices|home-settings|theme|settings|seo\/(item|settings|redirects)|brands|categories|manufacturers|vehicles|products)\//;
async function refreshSite(path: string, method: string) {
  if (method === "GET" || !ON_SITE.test(path) || (path === "admin/seo/item/" && method === "POST")) return;
  // The save itself has worked; if this fails the site is still fresh within a minute.
  await fetch("/cache/clear", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRFToken": await csrfToken() }, body: '{"auto":true}' }).catch(() => null);
}

/** Downloads a file and reports API errors instead of saving them as a file. */
export async function download(path: string, params?: Params) {
  const response = await fetch(withParams(path, params), { credentials: "same-origin" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(response.status, data?.code ?? "error", data?.message ?? "فایل آماده نشد. دوباره تلاش کنید.");
  }
  const disposition = response.headers.get("content-disposition") ?? "";
  const encoded = /filename\*=utf-8''([^;]+)/i.exec(disposition)?.[1];
  const name = encoded ? decodeURIComponent(encoded) : (/filename="?([^";]+)"?/i.exec(disposition)?.[1] ?? "file");
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const newKey = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
