"use client";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";

/** Copies plain Latin text. Says so on the button itself and to screen readers; older phones without the clipboard API are served too. */
export function CopyButton({ text, label, className }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  useEffect(() => { if (!state) return; const t = setTimeout(() => setState(""), 2000); return () => clearTimeout(t); }, [state]);
  const copy = async () => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(text);
      else {
        const area = Object.assign(document.createElement("textarea"), { value: text });
        document.body.append(area); area.select();
        const ok = document.execCommand("copy"); area.remove();
        if (!ok) throw new Error();
      }
      setState("done");
    } catch { setState("failed"); }
  };
  return <Button variant="outline" onClick={copy} className={className}>{state === "done" ? <Check className="text-ok" /> : <Copy />}<span aria-live="polite">{state === "done" ? "کپی شد" : state === "failed" ? "کپی نشد" : label}</span></Button>;
}
