import { Guard } from "@/components/panel/shell";
import { ChartPage } from "@/features/admin/accounting";

export default function AdminFinanceChartRoute() {
  return <Guard need={["accounting.view"]}><ChartPage /></Guard>;
}
