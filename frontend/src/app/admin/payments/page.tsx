import { Guard } from "@/components/panel/shell";
import { PaymentMethods } from "@/features/admin/payment/methods";

export default function AdminPaymentsRoute() {
  return <Guard need={["payments.settings"]}><PaymentMethods /></Guard>;
}
