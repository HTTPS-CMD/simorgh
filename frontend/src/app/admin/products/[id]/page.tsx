import { Guard } from "@/components/panel/shell";
import { ProductPage } from "@/features/admin/catalog";

export default function AdminProductsIdRoute() {
  return <Guard need={["products.view"]}><ProductPage /></Guard>;
}
