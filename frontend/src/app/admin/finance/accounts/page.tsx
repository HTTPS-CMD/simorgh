import { Guard } from "@/components/panel/shell";
import { Accounts } from "@/features/admin/finance";

export default function AdminFinanceAccountsRoute() {
  return <Guard need={["finance.view", "credits.view"]}><Accounts /></Guard>;
}
