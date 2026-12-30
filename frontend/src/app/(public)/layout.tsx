import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { PageTransition } from "@/components/motion/page-transition";
import { TaxonomyProvider } from "@/features/catalog/taxonomy";
import { GoogleAnalytics } from "@/components/site/analytics";
import { getSettings, publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { getSeo, SiteSchema } from "@/lib/seo";
import { siteMetadata, siteViewport } from "@/lib/site-head";

export const generateMetadata = siteMetadata, generateViewport = siteViewport;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, taxonomy, seo] = await Promise.all([getSettings(), publicApi<Taxonomy>("taxonomy/"), getSeo()]);
  return (
    <TaxonomyProvider value={taxonomy}>
      {seo && <SiteSchema seo={seo} settings={settings} />}
      {seo?.ga4 && <GoogleAnalytics id={seo.ga4} />}
      <div className="flex min-h-dvh flex-col bg-page">
        <SiteHeader name={settings["company.name"]} logo={settings["company.logo"]} />
        <main id="main" className="flex-1 overflow-x-clip"><PageTransition><div>{children}</div></PageTransition></main>
        <SiteFooter settings={settings} taxonomy={taxonomy} />
      </div>
    </TaxonomyProvider>
  );
}
