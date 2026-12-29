import { Guard } from "@/components/panel/shell";
import { RegistrationPage } from "@/features/admin/customers";

export default function AdminRegistrationsIdRoute() {
  return <Guard need={["registrations.review"]}><RegistrationPage /></Guard>;
}
