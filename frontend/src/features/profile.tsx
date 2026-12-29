"use client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AutoForm } from "@/components/auto-form";
import { Badge, Card, Details, ErrorState, Ltr, PageHeader, Skeleton } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import type { Schema } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/mutate";
import { useSession } from "@/lib/session";

export function ProfilePage() {
  const { user, refetch } = useSession();
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: () => api<Schema["UserSession"][]>("auth/sessions/") });
  const close = useAction(() => api("auth/sessions/", { method: "DELETE" }), { success: "بقیهٔ نشست‌ها بسته شد." });
  if (!user) return null;
  return (
    <>
      <PageHeader title="حساب و رمز عبور" />
      {user.must_change_password && <p role="alert" className="mb-4 rounded-lg bg-wait-soft px-4 py-3 text-sm text-wait">این رمز را مدیر سیستم تعیین کرده است. برای ادامه، رمز خودتان را ثبت کنید.</p>}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="تغییر رمز عبور">
          <AutoForm key={String(user.must_change_password)} columns={1} submitLabel="ثبت رمز جدید" fields={[{ name: "current_password", label: "رمز فعلی", type: "password", required: true, autoComplete: "current-password" }, { name: "new_password", label: "رمز جدید", type: "password", required: true, min: 8 }, { name: "repeat", label: "تکرار رمز جدید", type: "password", required: true }]}
            check={(v) => (v.new_password === v.repeat ? null : { repeat: "تکرار رمز با رمز جدید یکی نیست." })}
            onSubmit={async (v) => { await api("auth/password/", { method: "POST", body: { current_password: v.current_password, new_password: v.new_password } }); toast.success("رمز عبور عوض شد."); await refetch(); }} />
        </Card>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <Card title="مشخصات"><Details items={[["نام", user.full_name], ["موبایل", <Ltr key="m">{user.mobile}</Ltr>], ["نقش", user.role_name], ...(user.customer ? [["کسب‌وکار", user.customer.business_name], ["کد مشتری", <Ltr key="c">{user.customer.code}</Ltr>]] as [string, React.ReactNode][] : [])]} /></Card>
          <Card title="دستگاه‌های واردشده" flush action={(sessions.data?.length ?? 0) > 1 && <ConfirmButton variant="dangerOutline" size="sm" title="بستن بقیهٔ نشست‌ها" description="همهٔ دستگاه‌ها به‌جز همین دستگاه از حساب خارج می‌شوند." confirmLabel="خروج از بقیه" danger onConfirm={() => close.mutateAsync()}>خروج از بقیه</ConfirmButton>}>
            {sessions.error ? <ErrorState error={sessions.error} /> : !sessions.data ? <Skeleton className="m-5 h-16" /> : <ul className="divide-y">{sessions.data.map((s) => <li key={s.id} className="px-5 py-3 text-sm"><div className="flex justify-between gap-3"><Ltr>{s.ip_address}</Ltr>{s.current && <Badge tone="ok">همین دستگاه</Badge>}</div><p className="truncate text-xs text-muted" dir="ltr">{s.user_agent}</p><p className="text-xs text-muted">ورود: {formatDateTime(s.created_at)}</p></li>)}</ul>}
          </Card>
        </div>
      </div>
    </>
  );
}
