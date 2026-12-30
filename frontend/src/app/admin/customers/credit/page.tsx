import { Guard } from "@/components/panel/shell";
import { Customers } from "@/features/admin/customers";

export default function AdminCreditCustomersRoute() {
  return <Guard need={["customers.view"]}><Customers type="credit" /></Guard>;
}
