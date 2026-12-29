import { Guard } from "@/components/panel/shell";
import { SiteContent } from "@/features/admin/site";

export default function AdminSiteRoute() {
  return <Guard need={["content.manage"]}><SiteContent /></Guard>;
}
