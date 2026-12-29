import { Guard } from "@/components/panel/shell";
import { Roles } from "@/features/admin/system";

export default function AdminRolesRoute() {
  return <Guard need={["roles.manage"]}><Roles /></Guard>;
}
