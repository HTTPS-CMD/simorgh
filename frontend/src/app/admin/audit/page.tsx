import { Guard } from "@/components/panel/shell";
import { Audit } from "@/features/admin/system";

export default function AdminAuditRoute() {
  return <Guard need={["audit.view"]}><Audit /></Guard>;
}
