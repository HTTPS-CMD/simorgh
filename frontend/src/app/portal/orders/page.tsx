import { Guard } from "@/components/panel/shell";
import { PortalOrders } from "@/features/portal/orders";

export default function PortalOrdersRoute() {
  return <Guard need={["portal.orders"]}><PortalOrders /></Guard>;
}
