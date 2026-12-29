import { Guard } from "@/components/panel/shell";
import { ReportPage } from "@/features/admin/reports";

export default function AdminReportsKeyRoute() {
  return <Guard need={["reports.sales", "reports.finance", "reports.inventory", "reports.employees"]}><ReportPage /></Guard>;
}
