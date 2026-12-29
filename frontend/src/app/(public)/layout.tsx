import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { getSettings } from "@/lib/api/server";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <SiteHeader name={settings["company.name"]} logo={settings["company.logo"]} />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter settings={settings} />
    </div>
  );
}
