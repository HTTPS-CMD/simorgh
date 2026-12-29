import { notFound, permanentRedirect } from "next/navigation";
import { publicApi } from "@/lib/api/server";
import type { Taxonomy } from "@/lib/api/types";
import { vehicleHref } from "@/lib/catalog";

/** Old address of a vehicle, by id. */
export default async function OldVehiclePage({ params, searchParams }: PageProps<"/vehicles/[id]">) {
  const { id } = await params, { category } = await searchParams, t = await publicApi<Taxonomy>("taxonomy/");
  if (!t?.vehicles.some((v) => String(v.id) === id)) notFound();
  permanentRedirect(`${vehicleHref(t, Number(id))}${typeof category === "string" ? `?category=${encodeURIComponent(category)}` : ""}`);
}
