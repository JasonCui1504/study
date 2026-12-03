"use client";

import type { Balance, Issue } from "../../../lib/balance";
import { hm, niceDate } from "../../../lib/time";

const LEVEL = {
  high: { dot: "#d95926", label: "Fix" },
  medium: { dot: "#c98500", label: "Improve" },
  low: { dot: "#8aa498", label: "Consider" },
};

/** The week's balance check: hours by category against the phase's targets, and what's missing. */
export default function BalancePanel({
  balance,
  weekLabel,
  upcoming,
  onFix,
  onPickWeek,
}: {
  balance: Balance;
  weekLabel: string;
  upcoming: { start: string; worst: Issue["level"] | null; count: number; study: number }[];
  onFix: (fix: NonNullable<Issue["fix"]>) => void;
  onPickWeek: (start: string) => void;
}) {
  const b = balance;
  const high = b.issues.filter((i) => i.level === "high").length;
  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-medium text-prose">Balance check</h2>
        <span className="text-xs text-faint">
          {weekLabel} · {b.phaseLabel}
        </span>
        <span className={`ml-auto text-xs ${b.issues.length ? (high ? "text-[#e7835a]" : "text-[#d6a443]") : "text-[#5fb877]"}`}>
          {b.issues.length ? `${b.issues.length} thing${b.issues.length === 1 ? "" : "s"} to look at` : "✓ Looks balanced"}
        </span>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-[1fr_1.3fr]">
        <div>
          <p className="text-[11px] text-faint">
            {hm(b.study)} study{b.work ? ` · ${hm(b.work)} work` : ""} · share of study time vs target for this phase
          </p>
          <ul className="mt-2 space-y-1.5">
            {b.rows.map((r) => {
              const share = b.study ? r.minutes / b.study : 0;
              const low = r.target && share < r.target[0];
              return (
                <li key={r.id}>
                  <div className="flex items-baseline gap-2 text-xs">
                    <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
                    <span className="text-subtle">{r.label}</span>
                    <span className="ml-auto tabular-nums text-faint">
                      {hm(r.minutes)} · <span className={low ? "text-[#d6a443]" : ""}>{Math.round(share * 100)}%</span>
                      {r.target && (
                        <span className="text-faint/80">
                          {" "}
                          / {Math.round(r.target[0] * 100)}–{Math.round(r.target[1] * 100)}%
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="relative mt-1 h-1.5 rounded-full bg-lift">
                    {r.target && (
                      <div
                        className="absolute inset-y-0 rounded-full bg-prose/15"
                        style={{ left: `${r.target[0] * 100}%`, width: `${(r.target[1] - r.target[0]) * 100}%` }}
                        title="Target range"
                      />
                    )}
                    <div className="relative h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, background: r.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center gap-3 text-[11px] text-faint">
            Sciences:
            {b.sections.map((s) => (
              <span key={s.id} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label} {hm(s.minutes)}
              </span>
            ))}
          </div>
        </div>

        <div>
          {b.issues.length ? (
            <ul className="space-y-2">
              {b.issues.map((i, k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL[i.level].dot }} title={LEVEL[i.level].label} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-prose">{i.text}</p>
                    <p className="text-[11px] text-faint">{i.why}</p>
                  </div>
                  {i.fix && (
                    <button
                      onClick={() => onFix(i.fix!)}
                      className="shrink-0 rounded border border-line px-2 py-1 text-[11px] text-subtle transition-colors hover:border-accent hover:text-prose"
                    >
                      {i.fix.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-faint">Every category is covered for this phase. Nice.</p>
          )}
        </div>
      </div>

      {upcoming.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="mr-1 text-[11px] text-faint">Coming weeks:</span>
          {upcoming.map((w) => (
            <button
              key={w.start}
              onClick={() => onPickWeek(w.start)}
              className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-[11px] text-subtle hover:border-faint hover:text-prose"
              title={w.count ? `${w.count} things to look at` : "Balanced"}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: w.worst ? LEVEL[w.worst].dot : "#5fb877" }} />
              {niceDate(w.start, { month: "short", day: "numeric" })}
              <span className="tabular-nums text-faint">{hm(w.study)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
