import { ImageResponse } from "next/og";
import { getTheme } from "@/lib/api/server";
import { iconSvg } from "@/lib/icon";

/** Programs that do not read the SVG ask for this address. An .ico file may hold a PNG after a 22-byte header. */
export async function GET() {
  const svg = Buffer.from(iconSvg(await getTheme(), { rounded: true, small: true, scale: 0.8 })).toString("base64");
  const png = Buffer.from(await new ImageResponse(<img src={`data:image/svg+xml;base64,${svg}`} width={32} height={32} alt="" />, { width: 32, height: 32 }).arrayBuffer());
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  return new Response(Buffer.concat([head, png]), { headers: { "Content-Type": "image/x-icon", "Cache-Control": "public, max-age=3600" } });
}
