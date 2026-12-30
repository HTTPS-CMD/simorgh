import { Guard } from "@/components/panel/shell";
import { PortalPriceLists } from "@/features/price-lists";

export default function PortalPriceListsRoute() {
  return <Guard need={["portal.catalog"]}><PortalPriceLists /></Guard>;
}
