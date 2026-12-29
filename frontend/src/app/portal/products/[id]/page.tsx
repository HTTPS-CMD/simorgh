import { Guard } from "@/components/panel/shell";
import { PortalProductPage } from "@/features/portal/products";

export default function PortalProductsIdRoute() {
  return <Guard need={["portal.catalog"]}><PortalProductPage /></Guard>;
}
