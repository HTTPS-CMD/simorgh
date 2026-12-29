import { Guard } from "@/components/panel/shell";
import { Products } from "@/features/admin/catalog";

export default function AdminProductsRoute() {
  return <Guard need={["products.view"]}><Products /></Guard>;
}
