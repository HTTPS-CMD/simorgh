import { Guard } from "@/components/panel/shell";
import { Orders } from "@/features/admin/orders";

export default function AdminOrdersStatusStatusRoute() {
  return <Guard need={["orders.view"]}><Orders /></Guard>;
}
