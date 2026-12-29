import { Guard } from "@/components/panel/shell";
import { NewProduct } from "@/features/admin/catalog";

export default function AdminProductsNewRoute() {
  return <Guard need={["products.create"]}><NewProduct /></Guard>;
}
