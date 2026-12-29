import { Guard } from "@/components/panel/shell";
import { Vehicles } from "@/features/admin/catalog";

export default function AdminVehiclesRoute() {
  return <Guard need={["products.view"]}><Vehicles /></Guard>;
}
