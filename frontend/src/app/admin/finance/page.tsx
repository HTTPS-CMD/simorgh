import { Guard } from "@/components/panel/shell";
import { FinanceDashboard } from "@/features/admin/finance";

export default function AdminFinanceRoute() {
  return <Guard need={["finance.view"]}><FinanceDashboard /></Guard>;
}
