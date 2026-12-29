import { Guard } from "@/components/panel/shell";
import { PortalCredit } from "@/features/portal/finance";

export default function PortalCreditRoute() {
  return <Guard need={["portal.finance"]}><PortalCredit /></Guard>;
}
