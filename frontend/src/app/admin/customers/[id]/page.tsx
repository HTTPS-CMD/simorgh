import { Guard } from "@/components/panel/shell";
import { CustomerPage } from "@/features/admin/customers";

export default function AdminCustomersIdRoute() {
  return <Guard need={["customers.view"]}><CustomerPage /></Guard>;
}
