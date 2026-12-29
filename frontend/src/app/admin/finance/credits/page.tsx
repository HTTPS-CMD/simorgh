import { Guard } from "@/components/panel/shell";
import { Credits } from "@/features/admin/finance";

export default function AdminFinanceCreditsRoute() {
  return <Guard need={["credits.view"]}><Credits /></Guard>;
}
