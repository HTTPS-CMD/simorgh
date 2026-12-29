import type { Taxonomy, TaxonomyVehicle } from "./api/types";

export type Maker = Taxonomy["manufacturers"][number];
/** Slugs come from the database and can be Persian; the router hands them over percent-encoded. */
export const fromUrl = (slug: string) => { try { return decodeURIComponent(slug); } catch { return slug; } };

export const makerPath = (base: string, maker: Maker) => `${base}/catalog/${encodeURIComponent(maker.slug)}`;
export const vehiclePath = (base: string, maker: Maker, vehicle: TaxonomyVehicle) => `${makerPath(base, maker)}/${encodeURIComponent(vehicle.slug)}`;

export const findMaker = (t: Taxonomy, slug: string) => t.manufacturers.find((m) => m.slug === fromUrl(slug));
export const modelsOf = (t: Taxonomy, maker: Maker) => t.vehicles.filter((v) => v.manufacturer === maker.id);
export const findVehicle = (t: Taxonomy, maker: Maker, slug: string) => modelsOf(t, maker).find((v) => v.slug === fromUrl(slug));
type Named = { slug: string };
export const categoryPath = (category: Named) => `/categories/${encodeURIComponent(category.slug)}`;
export const brandPath = (brand: Named) => `/brands/${encodeURIComponent(brand.slug)}`;
/** Link to a vehicle when only its id is known (search results, old addresses). */
export function vehicleHref(t: Taxonomy | null | undefined, id: number, base = "") {
  const vehicle = t?.vehicles.find((v) => v.id === id), maker = vehicle && t!.manufacturers.find((m) => m.id === vehicle.manufacturer);
  return maker ? vehiclePath(base, maker, vehicle) : `${base}/products?vehicle=${id}`;
}
/** Makers that have something to show come first; the order of the database is kept otherwise. */
export const listedMakers = (t: Taxonomy) => t.manufacturers.map((maker) => ({ maker, count: modelsOf(t, maker).length })).filter((m) => m.count > 0);
/** Photo of the product's own category, or of its parent: the stand-in when a product has no photo yet. */
export function categoryImage(t: Taxonomy | null | undefined, id: number) {
  const category = t?.categories.find((c) => c.id === id);
  return category?.image ?? t?.categories.find((c) => c.id === category?.parent)?.image ?? null;
}
