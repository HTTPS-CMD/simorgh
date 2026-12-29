import { Guard } from "@/components/panel/shell";
import { ProductImport } from "@/features/admin/catalog";

export default function AdminProductsImportRoute() {
  return <Guard need={["products.import"]}><ProductImport /></Guard>;
}
