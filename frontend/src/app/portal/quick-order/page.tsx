import { Guard } from "@/components/panel/shell";
import { QuickOrderPage } from "@/features/portal/checkout";

export default function PortalQuickOrderRoute() {
  return <Guard need={["portal.orders"]}><QuickOrderPage /></Guard>;
}
