import { Guard } from "@/components/panel/shell";
import { Customers } from "@/features/admin/customers";

export default function AdminCashCustomersRoute() {
  return <Guard need={["customers.view"]}><Customers type="cash" /></Guard>;
}
