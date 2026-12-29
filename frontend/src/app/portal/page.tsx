import { Guard } from "@/components/panel/shell";
import { PortalDashboard } from "@/features/portal/dashboard";

export default function PortalRoute() {
  return <Guard need={["portal.orders", "portal.catalog"]}><PortalDashboard /></Guard>;
}
