import { ImageResponse } from "next/og";
import { getTheme } from "@/lib/api/server";
import { shareSvg } from "@/lib/icon";

/** The Open Graph picture of pages without one of their own. */
export async function GET() {
  const svg = Buffer.from(shareSvg(await getTheme())).toString("base64");
  return new ImageResponse(<img src={`data:image/svg+xml;base64,${svg}`} width={1200} height={630} alt="" />, { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=3600" } });
}
