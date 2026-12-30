"use client";
import { X } from "lucide-react";
import { Dialog as RDialog, DropdownMenu, Popover as RPopover } from "radix-ui";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Textarea } from "./controls";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string; children: React.ReactNode; size?: "sm" | "md" | "lg" | "xl"; /** Closes on a click outside. For dialogs that hold no typed input. */ light?: boolean; footer?: React.ReactNode };
const WIDTH = { sm: "sm:max-w-md", md: "sm:max-w-xl", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" };

export function Dialog({ open, onOpenChange, title, description, children, size = "md", light, footer }: DialogProps) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 animate-fade bg-navy-deep/50 backdrop-blur-[2px]" />
        <RDialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onInteractOutside={(e) => { if (!light) e.preventDefault(); }}
          className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full animate-drawer flex-col rounded-t-3xl bg-card shadow-float outline-none sm:inset-x-4 sm:top-1/2 sm:bottom-auto sm:mx-auto sm:w-auto sm:-translate-y-1/2 sm:animate-in sm:rounded-2xl", WIDTH[size])}
        >
          <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <RDialog.Title className="text-lg">{title}</RDialog.Title>
              {description && <RDialog.Description className="mt-1 text-sm text-muted">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild><Button variant="ghost" size="iconSm" aria-label="بستن"><X /></Button></RDialog.Close>
          </header>
          <div className="overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
          {footer && <footer className="border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Sheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; children: React.ReactNode }) {
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-50 animate-fade bg-navy-deep/50 backdrop-blur-[2px]" />
        <RDialog.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[85vw] animate-sheet flex-col area-side outline-none">
          <RDialog.Title className="sr-only">{title}</RDialog.Title>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Popover({ trigger, children, className, open, onOpenChange, align = "end" }: {
  trigger: React.ReactNode; children: React.ReactNode; className?: string; open?: boolean; onOpenChange?: (o: boolean) => void; align?: "start" | "end";
}) {
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content align={align} sideOffset={6} collisionPadding={12} className={cn("z-[60] animate-in rounded-2xl border border-line/70 bg-card shadow-float outline-none", className)}>{children}</RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

export function Menu({ trigger, children }: { trigger: React.ReactNode; children: React.ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} className="z-[60] max-h-(--radix-dropdown-menu-content-available-height) min-w-48 animate-in overflow-y-auto overscroll-contain rounded-2xl border border-line/70 bg-card p-1.5 text-sm shadow-float">{children}</DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
export function MenuItem({ children, onSelect, danger, asChild }: { children: React.ReactNode; onSelect?: () => void; danger?: boolean; asChild?: boolean }) {
  return (
    <DropdownMenu.Item asChild={asChild} onSelect={onSelect}
      className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 outline-none data-highlighted:bg-page [&_svg]:size-4", danger && "text-bad data-highlighted:bg-bad-soft")}>
      {children}
    </DropdownMenu.Item>
  );
}

/** Asks before a sensitive action. With `reason`, the text is passed on ("required" blocks an empty one). */
export function ConfirmButton({ label, title, description, confirmLabel, onConfirm, reason, reasonLabel = "توضیح", danger, loading, children, ...button }: {
  label?: React.ReactNode; title: string; description?: string; confirmLabel: string; onConfirm: (reason: string) => Promise<unknown>; reason?: "required" | "optional"; reasonLabel?: string;
  danger?: boolean; loading?: boolean;
} & Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "className" | "disabled" | "children">) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const missing = reason === "required" && !text.trim();
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm(text.trim());
      setOpen(false);
      setText("");
    } catch {
      // The action shows its own error; the dialog stays open.
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button {...button} loading={loading} onClick={() => setOpen(true)}>{children ?? label}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={title} description={description} size="sm">
        {reason && (
          <label className="mb-5 block text-sm">
            <span className="mb-1.5 block font-medium text-title">{reasonLabel}{reason === "optional" && <span className="font-normal text-muted"> (اختیاری)</span>}</span>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} autoFocus />
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>انصراف</Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} disabled={missing} onClick={confirm}>{confirmLabel}</Button>
        </div>
      </Dialog>
    </>
  );
}
