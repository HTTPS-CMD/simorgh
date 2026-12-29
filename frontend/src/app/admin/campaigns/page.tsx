import { Guard } from "@/components/panel/shell";
import { Campaigns } from "@/features/admin/campaigns";

export default function AdminCampaignsRoute() {
  return <Guard need={["campaigns.view"]}><Campaigns /></Guard>;
}
