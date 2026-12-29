import { Guard } from "@/components/panel/shell";
import { Checks } from "@/features/admin/finance";

export default function AdminFinanceChecksRoute() {
  return <Guard need={["checks.view"]}><Checks /></Guard>;
}
