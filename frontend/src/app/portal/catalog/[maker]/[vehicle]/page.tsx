import { Guard } from "@/components/panel/shell";
import { PortalCatalog } from "@/features/portal/catalog";

export default function PortalCatalogRoute() {
  return <Guard need={["portal.catalog"]}><PortalCatalog /></Guard>;
}
