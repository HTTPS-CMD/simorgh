import { Guard } from "@/components/panel/shell";
import { InventoryPage } from "@/features/admin/inventory";

export default function AdminInventoryRoute() {
  return <Guard need={["inventory.view"]}><InventoryPage /></Guard>;
}
