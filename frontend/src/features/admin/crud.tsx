"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormDialog, type FormField, type Values } from "@/components/auto-form";
import { type Column, DataTable, type Filter } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/display";
import { ConfirmButton } from "@/components/ui/overlay";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/mutate";
import { useSession } from "@/lib/session";

type CrudProps<T> = {
  title: string; description?: string; noun: string; endpoint: string; columns: Column<T>[]; fields: FormField[] | ((row: T | null) => FormField[]); name: (row: T) => string; need: string; filters?: Filter[]; search?: string | false; ordering?: string;
  initial?: Values; toValues?: (row: T) => Values; transform?: (body: Values) => unknown; canDelete?: (row: T) => boolean; canEdit?: boolean; canCreate?: boolean; exportable?: boolean; empty?: string; embedded?: boolean; children?: React.ReactNode; actions?: (row: T) => React.ReactNode; id?: string;
  params?: Record<string, string | number | boolean>;
};
/** List, create, edit and delete for simple records. The API enforces the same permission. */
export function Crud<T extends { id: number }>({ title, description, noun, endpoint, columns, fields, name, need, filters, search, ordering, initial, toValues, transform, canDelete = () => true, canEdit = true, canCreate = true, exportable, empty, embedded, children, actions, id, params }: CrudProps<T>) {
  const { can } = useSession();
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const remove = useAction((row: T) => api(`${endpoint}${row.id}/`, { method: "DELETE" }), { success: `${noun} حذف شد.` });
  const allowed = can(need), row = editing === "new" ? null : editing;
  const add = allowed && canCreate && <Button onClick={() => setEditing("new")}><Plus />{noun} جدید</Button>;
  return (
    <>
      {!embedded && <PageHeader title={title} description={description}>{children}{add}</PageHeader>}
      <DataTable endpoint={endpoint} columns={columns} filters={filters} search={search} ordering={ordering} exportable={exportable} empty={empty ?? `${noun}ی ثبت نشده است`} toolbar={embedded && add} id={id} params={params} onRow={allowed && canEdit ? setEditing : undefined}
        actions={allowed || actions ? (r) => <>{actions?.(r)}{allowed && canEdit && <Button variant="ghost" size="iconSm" aria-label={`ویرایش ${name(r)}`} onClick={() => setEditing(r)}><Pencil /></Button>}{allowed && canDelete(r) && <ConfirmButton variant="ghost" size="iconSm" className="text-muted hover:text-bad" title={`حذف ${noun}`} description={`«${name(r)}» حذف می‌شود و قابل بازگشت نیست.`} confirmLabel="حذف" danger onConfirm={() => remove.mutateAsync(r)}><Trash2 aria-label={`حذف ${name(r)}`} /></ConfirmButton>}</> : undefined} />
      {editing && <FormDialog open onClose={() => setEditing(null)} title={row ? `ویرایش ${name(row)}` : `${noun} جدید`} path={row ? `${endpoint}${row.id}/` : endpoint} method={row ? "PATCH" : "POST"} fields={typeof fields === "function" ? fields(row) : fields} initial={row ? (toValues ? toValues(row) : (row as unknown as Values)) : initial} transform={transform} />}
    </>
  );
}
