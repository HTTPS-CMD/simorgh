import Link from "next/link";

export function Crumbs({ items, className = "" }: { items: { label: string; href?: string }[]; className?: string }) {
  return (
    <nav aria-label="مسیر" className={`text-sm text-muted ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-2">
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-2">{i > 0 && <span aria-hidden>/</span>}
            {c.href ? <Link href={c.href} className="inline-flex min-h-11 items-center transition-colors hover:text-title hover:underline">{c.label}</Link> : <span aria-current="page" className="font-medium text-title">{c.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}
