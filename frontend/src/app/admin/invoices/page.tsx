import { Guard } from "@/components/panel/shell";
import { Invoices } from "@/features/admin/invoices";

export default function AdminInvoicesRoute() {
  return <Guard need={["invoices.view"]}><Invoices /></Guard>;
}
