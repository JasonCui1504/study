/** Share correct as a bar, coloured by how good it is, with "n/total · pct". */
export default function AccuracyBar({ correct, total, color }: { correct: number; total: number; color?: string }) {
  const pct = total ? correct / total : 0;
  const fill = color ?? (pct >= 0.75 ? "#4a7c59" : pct >= 0.6 ? "#c98500" : "#d95926");
  return (
    <div>
      <div className="flex text-[11px] tabular-nums text-faint">
        <span>
          {correct}/{total}
        </span>
        <span className="ml-auto text-subtle">{total ? `${Math.round(pct * 100)}%` : "—"}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lift">
        <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: fill }} />
      </div>
    </div>
  );
}
