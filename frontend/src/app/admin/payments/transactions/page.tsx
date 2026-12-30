import { Guard } from "@/components/panel/shell";
import { Transactions } from "@/features/admin/payment/transactions";

export default function AdminPaymentsTransactionsRoute() {
  return <Guard need={["payments.view"]}><Transactions /></Guard>;
}
