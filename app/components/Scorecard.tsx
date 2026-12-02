import Link from "next/link";
import { dayScore, TARGET_KEYS, type DayProgress } from "../../lib/sprint";
import type { Targets } from "../../lib/settings";
import { hm, niceDate } from "../../lib/time";
import { labelCls, panelCls } from "../ui";

const fmt = (id: string, v: number) => (id === "minutes" ? hm(v) : String(v));
const cellColor = (s: number | null) =>
  s == null ? "var(--lift)" : s >= 1 ? "#5fb877" : s >= 0.75 ? "#3f8f56" : s >= 0.5 ? "#2d6a45" : s > 0 ? "#24503a" : "#1c2820";

/** Today's progress against the daily targets, and a grid of how the last weeks went. */
export default function Scorecard({ days, targets }: { days: DayProgress[]; targets: Targets }) {
  const today = days[days.length - 1];
  const active = TARGET_KEYS.filter((k) => targets[k.id] > 0);
  const scored = days.slice(0, -1).map((d) => dayScore(d, targets));
  const hit = scored.filter((s) => s === 1).length;
  // Streak of days with every target hit, counting back from yesterday (today counts once it's hit).
  let streak = dayScore(today, targets) === 1 ? 1 : 0;
  for (let i = scored.length - 1; i >= 0 && scored[i] === 1; i--) streak++;

  return (
    <section className={panelCls}>
      <div className="mb-3 flex items-center">
        <h2 className="text-base font-medium text-prose">Daily targets</h2>
        <span className="ml-2 text-xs text-faint">{streak ? `🔥 ${streak}-day streak of full days` : ""}</span>
        <Link href="/settings#targets" className="ml-auto text-xs text-faint hover:text-prose">
          Edit targets →
        </Link>
      </div>
      {active.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {active.map((k) => {
            const v = today[k.id];
            const goal = targets[k.id];
            const pct = Math.min(100, (v / goal) * 100);
            return (
              <div key={k.id}>
                <p className={labelCls}>{k.label}</p>
                <p className="mt-0.5 text-sm tabular-nums text-prose">
                  {fmt(k.id, v)} <span className="text-faint">/ {fmt(k.id, goal)}</span> {v >= goal && <span className="text-[#5fb877]">✓</span>}
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lift">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: v >= goal ? "#5fb877" : "#4a7c59" }} />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-faint">No targets set. Add them in Settings.</p>
      )}
      {active.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center gap-2">
            <p className="text-[11px] text-faint">Last {days.length} days</p>
            <p className="ml-auto text-[11px] text-faint">
              {hit}/{days.length - 1} past days fully hit
            </p>
          </div>
          <div className="mt-1 flex gap-1">
            {days.map((d) => {
              const s = dayScore(d, targets);
              const tip = `${niceDate(d.date)}: ${active.map((k) => `${k.label} ${fmt(k.id, d[k.id])}/${fmt(k.id, targets[k.id])}`).join(", ")}`;
              return <div key={d.date} title={tip} className="h-5 flex-1 rounded-sm" style={{ background: cellColor(s), outline: d === today ? "1px solid var(--faint)" : undefined }} />;
            })}
          </div>
        </div>
      )}
    </section>
  );
}
