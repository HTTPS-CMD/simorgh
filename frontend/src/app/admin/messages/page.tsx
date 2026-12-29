import { Guard } from "@/components/panel/shell";
import { Messages } from "@/features/admin/system";

export default function AdminMessagesRoute() {
  return <Guard need={["contact.view"]}><Messages /></Guard>;
}
