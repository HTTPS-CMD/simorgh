import { Guard } from "@/components/panel/shell";
import { Customers } from "@/features/admin/customers";

export default function AdminCustomersRetailersRoute() {
  return <Guard need={["customers.view"]}><Customers type="retailer" /></Guard>;
}
