import { Guard } from "@/components/panel/shell";
import { InvoicePage } from "@/features/admin/invoices";

export default function AdminInvoicesIdRoute() {
  return <Guard need={["invoices.view"]}><InvoicePage /></Guard>;
}
