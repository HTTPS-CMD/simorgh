import { Guard } from "@/components/panel/shell";
import { SeoPage } from "@/features/admin/seo";

export default function AdminSeoRoute() {
  return <Guard need={["seo.manage"]}><SeoPage /></Guard>;
}
