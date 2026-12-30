import { FocusHeader } from "@/components/focus-header";
import { Missing } from "@/components/site/missing";
import { getSettings } from "@/lib/api/server";

export default async function NotFound() {
  const settings = await getSettings();
  return <div className="min-h-dvh bg-card"><FocusHeader name={settings["company.name"]} logo={settings["company.logo"]} /><main id="main"><Missing /></main></div>;
}
