import { Guard } from "@/components/panel/shell";
import { Ledger } from "@/features/admin/accounting";

export default function AdminFinanceLedgerRoute() {
  return <Guard need={["accounting.view"]}><Ledger /></Guard>;
}
