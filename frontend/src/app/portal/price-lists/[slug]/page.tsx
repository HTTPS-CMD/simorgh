import { Guard } from "@/components/panel/shell";
import { PortalPriceList } from "@/features/price-lists";

export default function PortalPriceListRoute() {
  return <Guard need={["portal.catalog"]}><PortalPriceList /></Guard>;
}
