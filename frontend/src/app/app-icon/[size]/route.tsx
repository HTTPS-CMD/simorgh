import { ImageResponse } from "next/og";
import { getTheme } from "@/lib/api/server";
import { iconSvg } from "@/lib/icon";

const SIZES: Record<string, [number, object]> = { "180": [180, { scale: 0.84 }], "192": [192, { rounded: true }], "512": [512, { rounded: true }], "mask-512": [512, { scale: 0.74 }] };

/** PNG icons of the installed app; phones do not take the SVG. */
export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const found = SIZES[(await params).size];
  if (!found) return new Response(null, { status: 404 });
  const [size, look] = found, svg = Buffer.from(iconSvg(await getTheme(), look)).toString("base64");
  return new ImageResponse(<img src={`data:image/svg+xml;base64,${svg}`} width={size} height={size} alt="" />, { width: size, height: size, headers: { "Cache-Control": "public, max-age=3600" } });
}
