import { Guard } from "@/components/panel/shell";
import { Reservations } from "@/features/admin/inventory";

export default function AdminInventoryReservationsRoute() {
  return <Guard need={["inventory.view"]}><Reservations /></Guard>;
}
