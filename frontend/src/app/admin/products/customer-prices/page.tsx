import { Guard } from "@/components/panel/shell";
import { CustomerPrices } from "@/features/admin/customers";

export default function AdminProductsCustomerPricesRoute() {
  return <Guard need={["prices.view"]}><CustomerPrices /></Guard>;
}
