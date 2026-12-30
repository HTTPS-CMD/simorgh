import { AuthLayout } from "@/components/auth-layout";
import { getSettings } from "@/lib/api/server";
import { siteMetadata, siteViewport } from "@/lib/site-head";

export const generateMetadata = siteMetadata, generateViewport = siteViewport;

export default async function Layout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return <AuthLayout name={settings["company.name"]} logo={settings["company.logo"]}>{children}</AuthLayout>;
}
