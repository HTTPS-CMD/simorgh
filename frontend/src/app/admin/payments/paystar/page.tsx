import { Guard } from "@/components/panel/shell";
import { PaystarSettings } from "@/features/admin/payment/methods";

export default function AdminPaymentsPaystarRoute() {
  return <Guard need={["payments.settings"]}><PaystarSettings /></Guard>;
}
