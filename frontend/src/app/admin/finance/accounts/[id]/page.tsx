import { Guard } from "@/components/panel/shell";
import { AccountPage } from "@/features/admin/finance";

export default function AdminFinanceAccountsIdRoute() {
  return <Guard need={["finance.view", "credits.view"]}><AccountPage /></Guard>;
}
