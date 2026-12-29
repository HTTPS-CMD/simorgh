import { Guard } from "@/components/panel/shell";
import { Notifications } from "@/features/admin/system";

export default function AdminNotificationsRoute() {
  return <Guard need={["notifications.manage"]}><Notifications /></Guard>;
}
