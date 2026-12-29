import { Guard } from "@/components/panel/shell";
import { PortalPayments } from "@/features/portal/payments";

export default function PortalPaymentsRoute() {
  return <Guard need={["portal.payments"]}><PortalPayments /></Guard>;
}
