"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { formatNumber, compactMoney, toFa } from "@/lib/format";
import { useMoney } from "@/lib/session";

export type Point = { label: string; value: number };
type ChartProps = { data: Point[]; name: string; money?: boolean; kind?: "line" | "bar" | "rank"; height?: number; labelTitle?: string };
const INK = { fontSize: 12, fill: "var(--color-muted)" };
const SERIES = "var(--color-chart)";

/** One measure, one axis. "rank" is for long names: horizontal bars, largest first. */
export function Chart({ data, name, money: isMoney, kind = "line", height = 260, labelTitle = "عنوان" }: ChartProps) {
  const [table, setTable] = useState(false);
  const { money, unit, unitLabel } = useMoney();
  const short = (v: number) => (isMoney ? compactMoney(v, unit) : formatNumber(v));
  const full = (v: number) => (isMoney ? money(v) : formatNumber(v));
  const tip = <Tooltip cursor={{ fill: "color-mix(in srgb, var(--color-navy) 5%, transparent)", stroke: "var(--color-field-line)" }} content={({ active, payload }) => (active && payload?.[0] ? <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-lg"><p className="text-muted">{(payload[0].payload as Point).label}</p><p className="nums font-bold text-title">{full((payload[0].payload as Point).value)}</p></div> : null)} />;
  return (
    <figure>
      <figcaption className="mb-3 flex items-center justify-between text-xs text-muted"><span>{name}{isMoney && ` (${unitLabel})`}</span><Button variant="ghost" size="sm" onClick={() => setTable(!table)}>{table ? "نمودار" : "جدول"}</Button></figcaption>
      {table ? (
        <div className="overflow-y-auto" style={{ maxHeight: height }}><table className="nums w-full text-sm"><thead className="sticky top-0 bg-card text-xs text-muted"><tr><th className="py-1.5 text-start font-medium">{labelTitle}</th><th className="py-1.5 text-end font-medium">{name}</th></tr></thead><tbody>{data.map((p, i) => <tr key={i} className="border-t"><td className="py-1.5">{p.label}</td><td className="py-1.5 text-end">{full(p.value)}</td></tr>)}</tbody></table></div>
      ) : kind === "rank" ? <Rank data={data} full={short} /> : (
        <div dir="ltr" style={{ height }} role="img" aria-label={`${name}، ${toFa(data.length)} نقطه`}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === "line" ? (
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="label" tick={INK} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} reversed minTickGap={40} /><YAxis orientation="right" tick={INK} tickLine={false} axisLine={false} tickFormatter={short} width={78} />{tip}
                <Line dataKey="value" name={name} stroke={SERIES} strokeWidth={2} dot={data.length < 3 ? { r: 4, fill: SERIES } : false} activeDot={{ r: 5, stroke: "var(--color-card)", strokeWidth: 2 }} isAnimationActive={false} type="linear" />
              </LineChart>
            ) : (
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="label" tick={INK} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} reversed minTickGap={12} /><YAxis orientation="right" tick={INK} tickLine={false} axisLine={false} tickFormatter={short} width={78} />{tip}
                <Bar dataKey="value" name={name} fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

function Rank({ data, full }: { data: Point[]; full: (v: number) => string }) {
  const top = Math.max(1, ...data.map((d) => d.value));
  return <ul className="grid gap-3">{data.map((d, i) => <li key={i} title={`${d.label}: ${full(d.value)}`}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{d.label}</span><span className="nums shrink-0 text-title">{full(d.value)}</span></div><div className="h-2 rounded-e-none rounded-s"><div className="h-2 min-w-0.5 rounded-e-sm" style={{ width: `${Math.max(0, d.value / top) * 100}%`, background: SERIES }} /></div></li>)}</ul>;
}
