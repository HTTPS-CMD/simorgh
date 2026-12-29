import { Guard } from "@/components/panel/shell";
import { PortalProducts } from "@/features/portal/catalog";

export default function PortalProductsRoute() {
  return <Guard need={["portal.catalog"]}><PortalProducts /></Guard>;
}
