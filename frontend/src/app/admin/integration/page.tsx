import { Guard } from "@/components/panel/shell";
import { Integration } from "@/features/admin/integration";

export default function AdminIntegrationRoute() {
  return <Guard need={["integration.view"]}><Integration /></Guard>;
}
