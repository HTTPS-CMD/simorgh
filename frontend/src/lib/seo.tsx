import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Crumbs } from "@/features/catalog/crumbs";
import { BACKEND, INTERNAL, publicApi } from "./api/server";
import type { PublicSettings, Schema, Taxonomy } from "./api/types";

export const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3100").replace(/\/$/, "");
export const absolute = (path: string) => (path.startsWith("http") ? path : SITE_URL + path);

export type Seo = {
  site_name: string; blocked: boolean; sitemap: boolean; llms: boolean; og_image: string | null; twitter_card: "summary" | "summary_large_image"; twitter_site: string; profiles: string[];
  schema: boolean; org_type: string; breadcrumbs: boolean; search_box: boolean; robots_extra: string; ga4: string; indexnow_key: string; verify: Record<"google" | "bing" | "yandex" | "pinterest", string>;
};
type Seen = { path: string; title: string; description: string; canonical: string; index: boolean; follow: boolean; image: string | null; og_title: string; og_description: string };
export type Kind = "page" | "product" | "category" | "brand" | "manufacturer" | "vehicle";

export const getSeo = () => publicApi<Seo>("seo/");

/** Head of a public page. Templates, overrides and hidden pages are decided by the server, the same way the panel shows them. */
export async function seoMeta(kind: Kind, key: string | number): Promise<Metadata> {
  const [seen, seo] = await Promise.all([publicApi<Seen>("seo/meta/", { kind, key: String(key) }), getSeo()]);
  if (!seen) return {};
  const images = seen.image ? [seen.image] : undefined;
  return {
    title: { absolute: seen.title }, description: seen.description, alternates: { canonical: seen.canonical },
    robots: { index: seen.index, follow: seen.follow, googleBot: { index: seen.index, follow: seen.follow, "max-image-preview": "large", "max-snippet": -1 } },
    openGraph: { type: "website", locale: "fa_IR", siteName: seo?.site_name, url: seen.path, title: seen.og_title, description: seen.og_description, images },
    twitter: { card: seo?.twitter_card ?? "summary_large_image", site: seo?.twitter_site || undefined, title: seen.og_title, description: seen.og_description, images },
  };
}

/** Shows the 404 page and tells the panel which address was asked for. */
export async function missing(path: string): Promise<never> {
  const referrer = (await headers()).get("referer") ?? "";
  if (!/^\/(admin|portal)(\/|$)/.test(path)) await fetch(`${BACKEND}/api/public/seo/redirects/`, { method: "POST", cache: "no-store", headers: { ...INTERNAL, "Content-Type": "application/json" }, body: JSON.stringify({ path, referrer: referrer.slice(0, 2000) }) }).catch(() => null);
  notFound();
}

export const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") }} />;

export function SiteSchema({ seo, settings }: { seo: Seo; settings: PublicSettings }) {
  if (!seo.schema) return null;
  const provinces = settings["distribution.provinces"].length;
  return (
    <JsonLd data={{ "@graph": [
      { "@type": seo.org_type, "@id": `${SITE_URL}/#company`, name: settings["company.name"], legalName: settings["company.legal_name"] || undefined, url: SITE_URL, logo: absolute(settings["company.logo"] ?? "/icon.svg"),
        image: seo.og_image ? absolute(seo.og_image) : undefined, telephone: settings["company.phone"] || undefined, email: settings["company.email"] || undefined, description: settings["company.about"] || undefined,
        address: settings["company.address"] ? { "@type": "PostalAddress", streetAddress: settings["company.address"], addressCountry: "IR" } : undefined, areaServed: provinces ? "IR" : undefined, sameAs: seo.profiles.length ? seo.profiles : undefined },
      { "@type": "WebSite", "@id": `${SITE_URL}/#site`, url: SITE_URL, name: seo.site_name, inLanguage: "fa-IR", publisher: { "@id": `${SITE_URL}/#company` },
        potentialAction: seo.search_box ? { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/products?search={search_term_string}` }, "query-input": "required name=search_term_string" } : undefined },
    ] }} />
  );
}

/** Breadcrumbs for people and, unless switched off in the panel, for search results. `path` is the page itself. */
export async function SeoCrumbs({ items, path, className }: { items: { label: string; href?: string }[]; path: string; className?: string }) {
  const seo = await getSeo(), all = items[0]?.href === "/" ? items : [{ label: "صفحهٔ اصلی", href: "/" }, ...items];
  return (
    <>
      <Crumbs items={items} className={className} />
      {seo?.breadcrumbs && <JsonLd data={{ "@type": "BreadcrumbList", itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: absolute(c.href ?? path) })) }} />}
    </>
  );
}

/** Prices are private, so the schema has none and says nothing about availability either. */
export async function ProductSchema({ product: p, taxonomy }: { product: Schema["PublicProduct"]; taxonomy: Taxonomy | null }) {
  const seo = await getSeo();
  if (!seo?.schema) return null;
  const ids = p.vehicles.map((v) => v.id), cars = taxonomy?.vehicles.filter((v) => ids.includes(v.id)) ?? [];
  return <JsonLd data={{ "@type": "Product", "@id": `${SITE_URL}/products/${p.id}#product`, name: p.name, sku: p.sku, url: `${SITE_URL}/products/${p.id}`, category: p.category_name, brand: { "@type": "Brand", name: p.brand_name }, description: p.description || undefined,
    image: p.images.length ? p.images.map(absolute) : undefined, isAccessoryOrSparePartFor: cars.length ? cars.map((v) => ({ "@type": "Car", name: `${v.brand} ${v.name}` })) : undefined }} />;
}
