import { Guard } from "@/components/panel/shell";
import { Movements } from "@/features/admin/inventory";

export default function AdminInventoryMovementsRoute() {
  return <Guard need={["inventory.view"]}><Movements /></Guard>;
}
