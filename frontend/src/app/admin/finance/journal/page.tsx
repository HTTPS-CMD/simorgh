import { Guard } from "@/components/panel/shell";
import { JournalPage } from "@/features/admin/accounting";

export default function AdminFinanceJournalRoute() {
  return <Guard need={["accounting.view"]}><JournalPage /></Guard>;
}
