"use client";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/auto-form";
import { api } from "@/lib/api/client";
import type { Session } from "@/lib/api/types";
import { offerInstall } from "@/lib/install";
import { homeFor, SESSION_KEY, useSession } from "@/lib/session";

/** Only paths inside this site are followed after sign-in. */
const safeNext = (next: string | null) => (next && /^\/(portal|admin)(\/|$|\?)/.test(next) ? next : null);

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const client = useQueryClient(), { user } = useSession();
  const enter = useCallback((who: Session) => {
    const home = homeFor(who);
    router.replace(next && next.startsWith(who.kind === "staff" ? "/admin" : "/portal") && home !== "/portal/registration" ? next : home);
  }, [next, router]);
  // Someone who opens the installed app while still signed in goes straight to their panel.
  useEffect(() => { if (user) enter(user); }, [user, enter]);
  return (
    <AutoForm columns={1} submitLabel="ورود" fields={[{ name: "mobile", label: "موبایل", type: "mobile", required: true, autoComplete: "username" }, { name: "password", label: "رمز عبور", type: "password", required: true, autoComplete: "current-password" }]}
      onSubmit={async (values) => {
        const { user } = await api<{ user: Session }>("auth/login/", { method: "POST", body: values });
        client.clear();
        offerInstall("login");
        client.setQueryData(SESSION_KEY, user);
        enter(user);
      }}>
      <Link href="/forgot-password" className="mt-3 inline-block text-sm text-muted hover:text-title hover:underline">رمز را فراموش کرده‌ام</Link>
    </AutoForm>
  );
}

export function ResetForm() {
  const [mobile, setMobile] = useState("");
  const router = useRouter();
  if (!mobile) return <><p className="mb-5 text-sm text-muted">شمارهٔ موبایل حساب را وارد کنید تا کد تأیید پیامک شود.</p><AutoForm key="request" columns={1} submitLabel="فرستادن کد" fields={[{ name: "mobile", label: "موبایل", type: "mobile", required: true }]}
    onSubmit={async (v) => { await api("auth/password-reset/", { method: "POST", body: v }); setMobile(String(v.mobile)); }} /></>;
  return <><p className="mb-5 text-sm text-muted">اگر این شماره حساب داشته باشد، کد تأیید برایش پیامک شده است.</p><AutoForm key="confirm" columns={1} submitLabel="ثبت رمز جدید" onCancel={() => setMobile("")}
    fields={[{ name: "code", label: "کد تأیید", required: true, ltr: true, autoComplete: "one-time-code" }, { name: "new_password", label: "رمز جدید", type: "password", required: true, min: 8 }]}
    onSubmit={async (v) => { await api("auth/password-reset/confirm/", { method: "POST", body: { mobile, ...v } }); toast.success("رمز جدید ثبت شد. وارد شوید."); router.push("/login"); }} /></>;
}
