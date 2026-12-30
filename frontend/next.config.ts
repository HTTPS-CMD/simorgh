import type { NextConfig } from "next";

const backend = process.env.BACKEND_URL ?? "http://localhost:8100";
const isDev = process.env.NODE_ENV !== "production";

/** `analytics` opens the policy for Google Analytics, on the public pages only. It loads only when an id is set in the SEO settings. */
const csp = (analytics = false) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${analytics ? " https://www.googletagmanager.com" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${analytics ? " https://www.googletagmanager.com https://*.google-analytics.com" : ""}`,
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}${analytics ? " https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: import.meta.dirname },
  // Django URLs end with a slash; keep them as they are.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*/` }];
  },
  async redirects() {
    return [["retailers", "credit"], ["technicians", "cash"]].map(([old, now]) => ({ source: `/admin/customers/${old}`, destination: `/admin/customers/${now}`, permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/((?!api/).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp() },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      { source: "/((?!api/|admin|portal|login|forgot-password|d/).*)", headers: [{ key: "Content-Security-Policy", value: csp(true) }] },
      // Accounts and shared documents never belong in search results, whatever the SEO settings say.
      { source: "/:area(admin|portal|login|forgot-password|d)/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};
export default config;
