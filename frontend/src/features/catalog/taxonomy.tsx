"use client";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { createContext, use } from "react";
import { api } from "@/lib/api/client";
import type { Taxonomy } from "@/lib/api/types";

const Seed = createContext<Taxonomy | null>(null);
/** Public pages render the makers, vehicles and categories on the server and hand them down here. */
export const TaxonomyProvider = ({ value, children }: { value: Taxonomy | null; children: React.ReactNode }) => <Seed value={value}>{children}</Seed>;

export function useTaxonomy() {
  const seed = use(Seed);
  const query = useQuery({ queryKey: ["taxonomy"], queryFn: () => api<Taxonomy>("public/taxonomy/"), staleTime: 300_000, enabled: !seed });
  return { taxonomy: seed ?? query.data ?? null, error: query.error, refetch: query.refetch };
}
/** The same catalogue lives on the site and inside the customer panel; links stay on the side the person is on. */
export const useBase = () => (usePathname().startsWith("/portal") ? "/portal" : "");
