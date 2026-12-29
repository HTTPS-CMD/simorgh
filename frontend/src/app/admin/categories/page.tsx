import { Guard } from "@/components/panel/shell";
import { Categories } from "@/features/admin/catalog";

export default function AdminCategoriesRoute() {
  return <Guard need={["products.view"]}><Categories /></Guard>;
}
