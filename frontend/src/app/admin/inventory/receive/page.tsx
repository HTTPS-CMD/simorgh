import { Guard } from "@/components/panel/shell";
import { StockOperation } from "@/features/admin/inventory";

export default function AdminInventoryReceiveRoute() {
  return <Guard need={["inventory.receive"]}><StockOperation receive /></Guard>;
}
