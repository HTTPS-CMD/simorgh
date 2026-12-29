import { Guard } from "@/components/panel/shell";
import { OrderPage } from "@/features/admin/orders";

export default function AdminOrdersIdRoute() {
  return <Guard need={["orders.view"]}><OrderPage /></Guard>;
}
