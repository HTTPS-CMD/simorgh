import { Guard } from "@/components/panel/shell";
import { CartPage } from "@/features/portal/checkout";

export default function PortalCartRoute() {
  return <Guard need={["portal.orders"]}><CartPage /></Guard>;
}
