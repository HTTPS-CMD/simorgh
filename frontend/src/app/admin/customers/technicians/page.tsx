import { Guard } from "@/components/panel/shell";
import { Customers } from "@/features/admin/customers";

export default function AdminCustomersTechniciansRoute() {
  return <Guard need={["customers.view"]}><Customers type="technician" /></Guard>;
}
