"use client";
import { CREST, HEAD } from "@/lib/brand";

/** Shown when even the frame of the site cannot be drawn, so it depends on nothing else. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeContent: "center", justifyItems: "center", gap: 12, padding: 24, textAlign: "center", font: "16px/1.9 Tahoma, sans-serif", color: "#2a2f4a", background: "#fff" }}>
        <title>سایت باز نشد</title>
        <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden><path fill="#020c79" fillRule="evenodd" d={HEAD} /><path fill="#ff7c01" d={CREST} /></svg>
        <h1 style={{ margin: 0, fontSize: 24, color: "#020c79" }}>سایت باز نشد</h1><p style={{ margin: 0 }}>چند دقیقهٔ دیگر دوباره امتحان کنید.</p>
        <button type="button" onClick={reset} style={{ marginTop: 8, height: 48, padding: "0 24px", border: 0, borderRadius: 12, background: "#ff7c01", color: "#01074d", font: "inherit", fontWeight: 700, cursor: "pointer" }}>باز کردن دوباره</button>
      </body>
    </html>
  );
}
