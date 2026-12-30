"use client";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AuthPanel } from "@/components/auth-layout";
import { AutoForm } from "@/components/auto-form";
import { turnGears } from "@/components/gear-train";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api/client";
import type { Session } from "@/lib/api/types";
import { toFa } from "@/lib/format";
import { offerInstall } from "@/lib/install";
import { homeFor, SESSION_KEY, useSession } from "@/lib/session";

/** Only panel pages of this site are followed after sign-in. The address is resolved first, the way the browser will read it. */
function safeNext(next: string | null) {
  if (!next?.startsWith("/")) return null;
  try {
    const own = "http://own.invalid", url = new URL(next, own);
    return url.origin === own && /^\/(portal|admin)(\/|$)/.test(url.pathname) ? url.pathname + url.search : null;
  } catch { return null; }
}
const withNext = (path: string, next: string | null) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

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
    <AutoForm columns={1} submitLabel="ورود" onPhase={turnGears} fields={[
      { name: "mobile", label: "موبایل", type: "mobile", required: true, autoComplete: "username" },
      { name: "password", label: "رمز عبور", type: "password", required: true, autoComplete: "current-password", aside: <Link href={withNext("/forgot-password", next)} className="inline-flex min-h-6 items-center text-sm text-muted underline-offset-4 hover:text-title hover:underline">فراموشی رمز</Link> },
    ]}
      onSubmit={async (values) => {
        const { user } = await api<{ user: Session }>("auth/login/", { method: "POST", body: values });
        client.clear();
        offerInstall("login");
        client.setQueryData(SESSION_KEY, user);
        enter(user);
      }} />
  );
}

const RESEND = 120;
/** The server sends one code every two minutes, so the button waits as long. */
function Resend({ mobile }: { mobile: string }) {
  const [left, setLeft] = useState(RESEND), [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false), running = left > 0;
  useEffect(() => { if (!running) return; const t = setInterval(() => setLeft((s) => s - 1), 1000); return () => clearInterval(t); }, [running]);
  const send = async () => {
    setBusy(true); setFailure("");
    try { await api("auth/password-reset/", { method: "POST", body: { mobile } }); setLeft(RESEND); }
    catch (e) { setFailure((e as Error).message); if ((e as ApiError).retryAfter) setLeft(Math.min((e as ApiError).retryAfter, 3600)); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-3 text-sm">
      {running ? <p className="flex min-h-11 items-center text-muted">ارسال دوباره تا <bdi dir="ltr" className="mx-1 font-medium [font-variant-numeric:tabular-nums]">{toFa(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`)}</bdi> دیگر</p>
        : <Button variant="ghost" className="-ms-3 px-3" loading={busy} onClick={send}>ارسال دوبارهٔ کد</Button>}
      {failure && <p role="alert" className="text-bad">{failure}</p>}
    </div>
  );
}

export function ResetForm() {
  const [mobile, setMobile] = useState(""), [last, setLast] = useState(""), [done, setDone] = useState(false);
  const next = safeNext(useSearchParams().get("next")), login = withNext("/login", next);
  const back = <>رمز را به خاطر آوردید؟ <Link href={login} className="inline-flex min-h-6 items-center font-bold text-title underline underline-offset-4">وارد شوید</Link></>;
  if (done) return (
    <AuthPanel key="done" title="رمز تازه ثبت شد" note="از این به بعد با همین رمز وارد شوید.">
      <div role="status" className="flex flex-col items-center gap-6 text-center"><CircleCheck className="size-16 animate-in text-ok" strokeWidth={1.4} aria-hidden /><span className="sr-only">رمز عوض شد.</span><Button asChild size="lg" className="w-full"><Link href={login}>رفتن به صفحهٔ ورود</Link></Button></div>
    </AuthPanel>
  );
  if (!mobile) return (
    <AuthPanel key="request" title="بازیابی رمز عبور" note="شمارهٔ موبایل حساب را وارد کنید تا کد تأیید پیامک شود." foot={back}>
      <AutoForm columns={1} submitLabel="فرستادن کد" onPhase={turnGears} initial={{ mobile: last }} fields={[{ name: "mobile", label: "موبایل", type: "mobile", required: true, autoComplete: "username" }]}
        onSubmit={async (v) => { await api("auth/password-reset/", { method: "POST", body: v }); setLast(String(v.mobile)); setMobile(String(v.mobile)); }} />
    </AuthPanel>
  );
  return (
    <AuthPanel key="confirm" title="کد و رمز تازه" note={<>اگر <bdi dir="ltr" className="font-medium text-ink">{toFa(mobile)}</bdi> حساب داشته باشد، کد شش‌رقمی برایش پیامک شده است. <button type="button" onClick={() => setMobile("")} className="min-h-6 font-bold text-title underline underline-offset-4">تغییر شماره</button></>} foot={back}>
      <AutoForm columns={1} submitLabel="ثبت رمز تازه" onPhase={turnGears}
        fields={[{ name: "code", label: "کد تأیید", type: "otp", required: true }, { name: "new_password", label: "رمز تازه", type: "password", required: true, min: 8, hint: "دست‌کم ۸ نویسه، ترکیب حرف و عدد" }]}
        onSubmit={async (v) => {
          try { await api("auth/password-reset/confirm/", { method: "POST", body: { mobile, ...v } }); }
          catch (e) { const x = e as ApiError; throw x.code === "invalid_code" ? new ApiError(x.status, x.code, x.message, { code: x.message }) : x; }
          setDone(true);
        }}>
        <Resend mobile={mobile} />
      </AutoForm>
    </AuthPanel>
  );
}
