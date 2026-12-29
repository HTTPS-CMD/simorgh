import { Guard } from "@/components/panel/shell";
import { SettingsPage } from "@/features/admin/system";

export default function AdminSettingsRoute() {
  return <Guard need={["settings.manage"]}><SettingsPage /></Guard>;
}
