import { Guard } from "@/components/panel/shell";
import { PortalFinance } from "@/features/portal/finance";

export default function PortalFinanceRoute() {
  return <Guard need={["portal.finance"]}><PortalFinance /></Guard>;
}
