import { Guard } from "@/components/panel/shell";
import { Payments } from "@/features/admin/finance";

export default function AdminFinanceDisbursementsRoute() {
  return <Guard need={["payments.view"]}><Payments out /></Guard>;
}
