"use client";
import { useQueryClient } from "@tanstack/react-query";
import { Eraser } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { api } from "@/lib/api/client";
import { clearSiteCache, showColors } from "@/lib/cache";
import type { Theme } from "@/lib/theme";
import { useSession } from "@/lib/session";

const NEED = ["settings.manage", "content.manage", "seo.manage", "theme.manage", "catalog.manage", "products.update"];

function useClear() {
  const client = useQueryClient(), router = useRouter(), [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await clearSiteCache();
      await client.invalidateQueries();
      showColors(await api<Theme>("public/theme/"));
      router.refresh();
      toast.success("کش سایت صفر شد. همهٔ صفحه‌ها دادهٔ تازه را نشان می‌دهند.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return { run, busy };
}
/** Always within reach at the top of the panel. */
export function ClearCacheButton() {
  const { can } = useSession(), { run, busy } = useClear();
  if (!can(...NEED)) return null;
  return <Button variant="outline" size="sm" className="h-11 px-3" loading={busy} onClick={run} aria-label="پاک کردن کش">{!busy && <Eraser />}<span className="hidden sm:inline">پاک کردن کش</span></Button>;
}
export function ClearCacheCard() {
  const { run, busy } = useClear();
  return <Card title="کش سایت" className="mt-6"><div className="flex flex-wrap items-center justify-between gap-4"><p className="max-w-2xl text-sm leading-7 text-muted">سایت برای سرعت بیشتر، دادهٔ صفحه‌ها را تا یک دقیقه نگه می‌دارد. بعد از ذخیره در کاتالوگ، بنرها، سئو و تنظیمات خودش تازه می‌شود. اگر تغییری را روی سایت ندیدید، کش را صفر کنید.</p><Button variant="navy" loading={busy} onClick={run}><Eraser />پاک کردن کش</Button></div></Card>;
}
