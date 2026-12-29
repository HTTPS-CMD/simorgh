import { Guard } from "@/components/panel/shell";
import { PortalInvoicePage } from "@/features/portal/finance";

export default function PortalInvoicesIdRoute() {
  return <Guard need={["portal.payments"]}><PortalInvoicePage /></Guard>;
}
