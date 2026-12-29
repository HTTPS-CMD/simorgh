"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api/client";
import type { PublicSettings, Session } from "./api/types";
import { formatMoney, type MoneyUnit, UNIT_LABEL } from "./format";

export const SESSION_KEY = ["session"];

export function useSession() {
  const query = useQuery({ queryKey: SESSION_KEY, queryFn: () => api<{ user: Session | null }>("auth/session/").then((r) => r.user), staleTime: 60_000 });
  const user = query.data ?? null;
  return { ...query, user, can: (...codes: string[]) => codes.some((c) => user?.permissions.includes(c)) };
}

export const homeFor = (user: Session) =>
  user.kind === "staff" ? "/admin" : user.customer?.registration_status === "approved" && user.customer.status === "active" ? "/portal" : "/portal/registration";

export function useSignOut() {
  const client = useQueryClient();
  return async () => {
    await api("auth/logout/", { method: "POST" });
    client.clear();
    // A full load on purpose: it drops every cached record of the previous user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };
}

export function useSettings() {
  return useQuery({ queryKey: ["public-settings"], queryFn: () => api<PublicSettings>("public/settings/"), staleTime: 300_000 }).data;
}

export function useMoney() {
  const unit: MoneyUnit = useSettings()?.["money.display_unit"] ?? "toman";
  return { unit, unitLabel: UNIT_LABEL[unit], money: (value: string | number | null | undefined, label = true) => formatMoney(value, unit, label) };
}
