import { GENERAL_COLOR, SECTIONS } from "../../../lib/sections";
import { hm, niceDate } from "../../../lib/time";
import type { Report } from "../../../lib/report";

// Study time per day (or per week for long ranges), stacked by section, on
// the white report page. Each segment has a native tooltip; the section table
// below the chart is its table view.

const SERIES = [...SECTIONS.map((s) => ({ id: s.id as string, label: s.short as string, color: s.color })), { id: "", label: "General", color: GENERAL_COLOR }];

export default function ReportChart({ chart }: { chart: Report["chart"] }) {
  const { points, unit } = chart;
  const W = 680;
  const H = 150;
  const left = 34;
  const bottom = 18;
  const pad = 8; // room above the top tick for its label
  const plotW = W - left;
  const plotH = H - bottom - pad;
  const maxH = Math.max(1, ...points.map((p) => p.total / 60));
  const step = maxH <= 2 ? 0.5 : maxH <= 6 ? 1 : maxH <= 15 ? 5 : 10;
  const top = Math.ceil(maxH / step) * step;
  const ticks = [0, top / 2, top];
  const y = (h: number) => pad + plotH - (h / top) * plotH;
  const slot = plotW / Math.max(points.length, 1);
  const barW = Math.max(2, Math.min(28, slot * 0.7));
  const used = SERIES.filter((s) => points.some((p) => (p.bySection[s.id] ?? 0) > 0));
  const labelEvery = Math.ceil(points.length / 8);
  const fmt = (d: string) => niceDate(d, { month: "short", day: "numeric" });

  return (
    <figure>
      {used.length > 1 && (
        <figcaption className="mb-1 flex flex-wrap gap-x-3 text-[11px] text-[#444]">
          {used.map((s) => (
            <span key={s.id} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full print:[print-color-adjust:exact]" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </figcaption>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full print:[print-color-adjust:exact]" role="img" aria-label={`Study time per ${unit}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="#e3e6e4" />
            <text x={left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#777">
              {t}h
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = left + i * slot + (slot - barW) / 2;
          let acc = 0;
          const segs = used
            .map((s) => ({ s, m: p.bySection[s.id] ?? 0 }))
            .filter((g) => g.m > 0)
            .map((g, j) => {
              const y0 = y(acc / 60);
              acc += g.m;
              const y1 = y(acc / 60);
              // 2px of white between stacked segments.
              const h = Math.max(1, y0 - y1 - (j ? 2 : 0));
              return (
                <rect key={g.s.id} x={x} y={y1} width={barW} height={h} rx={Math.min(2, barW / 3)} fill={g.s.color}>
                  <title>{`${unit === "week" ? "Week of " : ""}${fmt(p.date)} · ${g.s.label} ${hm(g.m)} (total ${hm(p.total)})`}</title>
                </rect>
              );
            });
          return (
            <g key={p.date}>
              {segs}
              {i % labelEvery === 0 && (
                <text x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#777">
                  {fmt(p.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
