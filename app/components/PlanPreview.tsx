import Link from "next/link";
import { itemCounts } from "../../lib/checklist";
import { isStudy } from "../../lib/planner";
import type { Task } from "../../lib/queries";
import { sectionColor } from "../../lib/sections";
import { clock, hm } from "../../lib/time";

const MAX = 6;

/**
 * A one-line-per-block glance at today's Schedule for the dashboard: time,
 * title and checklist progress, with the next study block highlighted. The
 * notes, tick boxes and Start buttons live on Today, which every row opens.
 */
export default function PlanPreview({ tasks, href, empty, showNext = true }: { tasks: Task[]; href: string; empty?: React.ReactNode; showNext?: boolean }) {
  if (!tasks.length)
    return empty ? (
      <p className="py-3 text-sm text-faint">{empty}</p>
    ) : (
      <p className="py-3 text-sm text-faint">
        Nothing on today&apos;s schedule.{" "}
        <Link href="/schedule" className="underline hover:text-prose">
          Add blocks in Schedule
        </Link>
      </p>
    );

  const next = showNext ? tasks.find((t) => !t.done && isStudy(t.kind)) : undefined;
  const shown = tasks.slice(0, MAX);
  return (
    <ul className="space-y-0.5">
      {shown.map((t) => {
        const isNext = t === next;
        const c = itemCounts(t.notes);
        return (
          <li key={t.id}>
            <Link
              href={href}
              className={`flex items-center gap-3 rounded px-2 py-1.5 text-sm transition-colors hover:bg-lift ${isNext ? "bg-accent-dim/40 ring-1 ring-accent/60" : ""} ${t.done ? "opacity-55" : ""}`}
            >
              <span className="w-[4.5rem] shrink-0 tabular-nums text-xs text-faint">{t.start_min != null ? clock(t.start_min) : "Any time"}</span>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(t.section) }} />
              <span className={`min-w-0 flex-1 truncate ${t.done ? "text-faint line-through" : "text-prose"}`}>{t.title}</span>
              {isNext && <span className="shrink-0 text-[10px] uppercase tracking-widest text-accent">Next</span>}
              <span className="shrink-0 tabular-nums text-xs text-faint">
                {t.done ? "✓" : c.total ? `${c.done}/${c.total}` : hm(t.duration_min)}
              </span>
            </Link>
          </li>
        );
      })}
      {tasks.length > MAX && (
        <li>
          <Link href={href} className="block px-2 py-1 text-xs text-faint hover:text-prose">
            +{tasks.length - MAX} more →
          </Link>
        </li>
      )}
    </ul>
  );
}
