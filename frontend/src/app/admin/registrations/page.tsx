import { Guard } from "@/components/panel/shell";
import { Registrations } from "@/features/admin/customers";

export default function AdminRegistrationsRoute() {
  return <Guard need={["registrations.review"]}><Registrations /></Guard>;
}
