import { Guard } from "@/components/panel/shell";
import { Payments } from "@/features/admin/finance";

export default function AdminFinancePaymentsRoute() {
  return <Guard need={["payments.view"]}><Payments /></Guard>;
}
