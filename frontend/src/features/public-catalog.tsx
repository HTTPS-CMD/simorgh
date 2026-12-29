"use client";
import { ProductCard } from "@/components/site/product-card";
import type { Page, Schema, Taxonomy } from "@/lib/api/types";
import { CatalogBrowser } from "./catalog";

export function PublicCatalog({ taxonomy, initial }: { taxonomy: Taxonomy; initial: Page<Schema["PublicProduct"]> | null }) {
  return <CatalogBrowser endpoint="public/products/" taxonomy={taxonomy} initial={initial} render={(p) => <ProductCard product={p} />} />;
}
