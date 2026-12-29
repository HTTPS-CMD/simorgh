import { Guard } from "@/components/panel/shell";
import { StockOperation } from "@/features/admin/inventory";

export default function AdminInventoryIssueRoute() {
  return <Guard need={["inventory.issue", "inventory.adjust"]}><StockOperation /></Guard>;
}
