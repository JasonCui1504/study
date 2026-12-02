import { panelCls } from "../ui";
import type { Checkin } from "../../lib/checkin";
import { addDays, niceDate } from "../../lib/time";

// Last 30 days of check-ins as three rows of cells (sleep, energy, stress),
// with study hours and any full-length that day underneath for comparison.

const shade = (v: number | null, lo: number, hi: number, invert = false) => {
  if (v == null) return "var(--lift)";
  let x = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  if (invert) x = 1 - x;
  return x >= 0.75 ? "#5fb877" : x >= 0.5 ? "#3f8f56" : x >= 0.25 ? "#c98500" : "#d95926";
};

export default function CheckinTrends({ rows, today, hours, exams }: { rows: Checkin[]; today: string; hours: Record<string, number>; exams: Record<string, number> }) {
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const by = new Map(rows.map((r) => [r.date, r]));
  const avg = (k: "sleep" | "energy" | "stress") => {
    const v = rows.map((r) => r[k]).filter((x): x is number => x != null).map(Number);
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "—";
  };
  const line = (label: string, k: "sleep" | "energy" | "stress", lo: number, hi: number, invert = false) => (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[11px] text-faint">{label}</span>
      <div className="flex flex-1 gap-0.5">
        {days.map((d) => {
          const v = by.get(d)?.[k] ?? null;
          return <div key={d} title={`${niceDate(d)}: ${v ?? "—"}`} className="h-4 flex-1 rounded-sm" style={{ background: shade(v == null ? null : Number(v), lo, hi, invert) }} />;
        })}
      </div>
      <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-faint">{avg(k)}</span>
    </div>
  );
  return (
    <section className={panelCls}>
      <h2 className="mb-1 text-base font-medium text-prose">Check-ins · last 30 days</h2>
      <p className="mb-3 text-xs text-faint">Green is good. The right column is the 30-day average. Watch for runs of orange before a dip in hours or scores.</p>
      <div className="space-y-1">
        {line("Sleep", "sleep", 5, 8.5)}
        {line("Energy", "energy", 1, 5)}
        {line("Stress", "stress", 1, 5, true)}
        <div className="flex items-end gap-2 pt-1">
          <span className="w-14 shrink-0 text-[11px] text-faint">Hours</span>
          <div className="flex h-8 flex-1 items-end gap-0.5">
            {days.map((d) => (
              <div key={d} title={`${niceDate(d)}: ${((hours[d] ?? 0) / 60).toFixed(1)} h${exams[d] ? ` · FL ${exams[d]}` : ""}`} className="flex flex-1 flex-col items-center justify-end">
                {exams[d] && <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-[#d55181]" />}
                <div className="w-full rounded-sm bg-accent" style={{ height: `${Math.min(100, ((hours[d] ?? 0) / 600) * 100)}%`, minHeight: hours[d] ? 2 : 0 }} />
              </div>
            ))}
          </div>
          <span className="w-10 shrink-0" />
        </div>
        <p className="pl-16 text-[10px] text-faint">● full-length taken that day</p>
      </div>
    </section>
  );
}
