import { Guard } from "@/components/panel/shell";
import { ChangeRequests } from "@/features/admin/orders";

export default function AdminChangeRequestsRoute() {
  return <Guard need={["orders.view"]}><ChangeRequests /></Guard>;
}
