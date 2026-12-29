import { Guard } from "@/components/panel/shell";
import { Customers } from "@/features/admin/customers";

export default function AdminCustomersRoute() {
  return <Guard need={["customers.view"]}><Customers /></Guard>;
}
