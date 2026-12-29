import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { TaxonomyProvider } from "@/features/catalog/taxonomy";
import { getSettings, publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, taxonomy] = await Promise.all([getSettings(), publicApi<Taxonomy>("taxonomy/")]);
  return (
    <TaxonomyProvider value={taxonomy}>
      <div className="flex min-h-dvh flex-col bg-page">
        <SiteHeader name={settings["company.name"]} logo={settings["company.logo"]} />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter settings={settings} taxonomy={taxonomy} />
      </div>
    </TaxonomyProvider>
  );
}
