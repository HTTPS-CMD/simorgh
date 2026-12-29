import { Guard } from "@/components/panel/shell";
import { PortalInvoices } from "@/features/portal/finance";

export default function PortalInvoicesRoute() {
  return <Guard need={["portal.payments"]}><PortalInvoices /></Guard>;
}
