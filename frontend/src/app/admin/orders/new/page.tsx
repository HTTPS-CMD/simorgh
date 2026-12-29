import { Guard } from "@/components/panel/shell";
import { NewOrder } from "@/features/admin/orders";

export default function AdminOrdersNewRoute() {
  return <Guard need={["orders.create"]}><NewOrder /></Guard>;
}
