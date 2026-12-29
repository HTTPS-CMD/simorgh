import { Guard } from "@/components/panel/shell";
import { Reports } from "@/features/admin/reports";

export default function AdminReportsRoute() {
  return <Guard need={["reports.sales", "reports.finance", "reports.inventory", "reports.employees"]}><Reports /></Guard>;
}
