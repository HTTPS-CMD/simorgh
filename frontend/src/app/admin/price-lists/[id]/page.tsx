import { Guard } from "@/components/panel/shell";
import { PriceList } from "@/features/admin/price-lists";

export default function AdminPriceListRoute() {
  return <Guard need={["products.view"]}><PriceList /></Guard>;
}
