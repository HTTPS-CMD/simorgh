import { Guard } from "@/components/panel/shell";
import { PortalCampaigns } from "@/features/portal/finance";

export default function PortalCampaignsRoute() {
  return <Guard need={["portal.catalog"]}><PortalCampaigns /></Guard>;
}
