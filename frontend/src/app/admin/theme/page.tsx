import { Guard } from "@/components/panel/shell";
import { ThemePage } from "@/features/admin/theme";

export default function AdminThemeRoute() {
  return <Guard need={["theme.manage"]}><ThemePage /></Guard>;
}
