import { Guard } from "@/components/panel/shell";
import { PortalChecks } from "@/features/portal/finance";

export default function PortalChecksRoute() {
  return <Guard need={["portal.finance"]}><PortalChecks /></Guard>;
}
