import { Guard } from "@/components/panel/shell";
import { CardToCard } from "@/features/admin/payment/cards";

export default function AdminPaymentsCardsRoute() {
  return <Guard need={["payments.settings"]}><CardToCard /></Guard>;
}
