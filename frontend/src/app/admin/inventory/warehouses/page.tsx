import { Guard } from "@/components/panel/shell";
import { Warehouses } from "@/features/admin/inventory";

export default function AdminInventoryWarehousesRoute() {
  return <Guard need={["inventory.settings"]}><Warehouses /></Guard>;
}
