import { Guard } from "@/components/panel/shell";
import { PortalProducts } from "@/features/portal/products";

export default function PortalProductsRoute() {
  return <Guard need={["portal.catalog"]}><PortalProducts /></Guard>;
}
