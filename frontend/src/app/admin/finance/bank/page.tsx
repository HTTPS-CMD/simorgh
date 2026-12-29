import { Guard } from "@/components/panel/shell";
import { Bank } from "@/features/admin/finance";

export default function AdminFinanceBankRoute() {
  return <Guard need={["bank.view"]}><Bank /></Guard>;
}
