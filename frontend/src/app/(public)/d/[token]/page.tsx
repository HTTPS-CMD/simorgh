"use client";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { ErrorState, PageSkeleton } from "@/components/ui/display";
import { InvoiceActions, InvoiceView } from "@/features/invoice-view";
import { api } from "@/lib/api/client";
import type { InvoiceDetail } from "@/lib/api/types";

export default function SharedDocumentPage() {
  const { token } = useParams<{ token: string }>();
  const { data, error } = useQuery({ queryKey: ["shared", token], queryFn: () => api<InvoiceDetail>(`public/documents/${token}/`) });
  return <div className="bg-page"><div className="wrap py-10">{error ? <ErrorState error={error} /> : !data ? <PageSkeleton /> : <><div className="no-print mx-auto mb-4 flex max-w-4xl justify-end gap-2"><InvoiceActions pdfPath={`public/documents/${token}/pdf/`} /></div><InvoiceView doc={data} /></>}</div></div>;
}
