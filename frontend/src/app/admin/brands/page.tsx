import { Guard } from "@/components/panel/shell";
import { Brands } from "@/features/admin/catalog";

export default function AdminBrandsRoute() {
  return <Guard need={["products.view"]}><Brands /></Guard>;
}
