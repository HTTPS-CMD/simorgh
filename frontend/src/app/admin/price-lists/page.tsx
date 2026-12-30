import { Guard } from "@/components/panel/shell";
import { PriceLists } from "@/features/admin/price-lists";

export default function AdminPriceListsRoute() {
  return <Guard need={["products.view"]}><PriceLists /></Guard>;
}
