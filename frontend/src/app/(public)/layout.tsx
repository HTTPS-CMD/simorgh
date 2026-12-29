import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { TaxonomyProvider } from "@/features/catalog/taxonomy";
import { GoogleAnalytics } from "@/components/site/analytics";
import type { Metadata, Viewport } from "next";
import { getSettings, getTheme, publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { getSeo, SiteSchema } from "@/lib/seo";
import { palette } from "@/lib/theme";

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeo(), v = seo?.verify;
  const other = Object.fromEntries([["msvalidate.01", v?.bing], ["p:domain_verify", v?.pinterest]].filter((e): e is [string, string] => Boolean(e[1])));
  return { verification: { google: v?.google || undefined, yandex: v?.yandex || undefined, other }, ...(seo?.blocked && { robots: { index: false, follow: false } }) };
}

/** The browser bar of phones follows the site header. */
export async function generateViewport(): Promise<Viewport> {
  return { themeColor: palette(await getTheme()).navy };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, taxonomy, seo] = await Promise.all([getSettings(), publicApi<Taxonomy>("taxonomy/"), getSeo()]);
  return (
    <TaxonomyProvider value={taxonomy}>
      {seo && <SiteSchema seo={seo} settings={settings} />}
      {seo?.ga4 && <GoogleAnalytics id={seo.ga4} />}
      <div className="flex min-h-dvh flex-col bg-page">
        <SiteHeader name={settings["company.name"]} logo={settings["company.logo"]} />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter settings={settings} taxonomy={taxonomy} />
      </div>
    </TaxonomyProvider>
  );
}
