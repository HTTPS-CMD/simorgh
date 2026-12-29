"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api/client";
import type { PortalProduct, Quote } from "@/lib/api/types";
import { toFa } from "@/lib/format";
import { useSession } from "@/lib/session";

/** True only after the server has said so: prices and the cart appear for approved, active customers and nobody else. */
export const useIsApproved = () => {
  const { user } = useSession();
  return user?.customer?.registration_status === "approved" && user.customer.status === "active";
};
export const CART_KEY = ["cart"];
export const useCart = (enabled = true) => useQuery({ queryKey: CART_KEY, queryFn: () => api<Quote>("portal/cart/"), enabled });

export function useCartActions() {
  const client = useQueryClient();
  const { data: cart } = useCart(useIsApproved());
  const [busy, setBusy] = useState(false);
  const inCart = (id: number) => cart?.lines.find((l) => l.product === id)?.quantity ?? 0;
  /** The screen follows the server's answer, never a guess. */
  const put = async (product: number, quantity: number, message?: string) => {
    setBusy(true);
    try {
      client.setQueryData(CART_KEY, await api<Quote>("portal/cart/", { method: "PUT", body: { product, quantity } }));
      if (message) toast.success(message);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return {
    busy, inCart, set: (p: PortalProduct, quantity: number) => put(p.id, quantity),
    add: (p: PortalProduct, quantity: number) => put(p.id, inCart(p.id) + quantity, `${toFa(quantity)} ${p.unit} «${p.name}» به سبد اضافه شد.`),
  };
}
