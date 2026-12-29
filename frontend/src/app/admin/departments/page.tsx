import { Guard } from "@/components/panel/shell";
import { Departments } from "@/features/admin/system";

export default function AdminDepartmentsRoute() {
  return <Guard need={["employees.manage"]}><Departments /></Guard>;
}
