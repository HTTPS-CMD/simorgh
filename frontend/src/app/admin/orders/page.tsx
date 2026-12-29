import { Guard } from "@/components/panel/shell";
import { Orders } from "@/features/admin/orders";

export default function AdminOrdersRoute() {
  return <Guard need={["orders.view"]}><Orders /></Guard>;
}
