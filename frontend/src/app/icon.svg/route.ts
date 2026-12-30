import { getTheme } from "@/lib/api/server";
import { iconSvg } from "@/lib/icon";

export async function GET() {
  return new Response(iconSvg(await getTheme(), { rounded: true, small: true, scale: 0.8 }), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" } });
}
