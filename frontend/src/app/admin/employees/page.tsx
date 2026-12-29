import { Guard } from "@/components/panel/shell";
import { Employees } from "@/features/admin/system";

export default function AdminEmployeesRoute() {
  return <Guard need={["employees.manage"]}><Employees /></Guard>;
}
