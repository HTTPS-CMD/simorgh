import { Guard } from "@/components/panel/shell";
import { PortalOrderPage } from "@/features/portal/orders";

export default function PortalOrdersIdRoute() {
  return <Guard need={["portal.orders"]}><PortalOrderPage /></Guard>;
}
