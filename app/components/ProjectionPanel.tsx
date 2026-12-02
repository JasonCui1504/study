import Link from "next/link";
import type { Projection, Upside } from "../../lib/projection";
import { section, sectionColor } from "../../lib/sections";
import { labelCls, panelCls } from "../ui";

/** Projected score range plus the topics with the most points available. */
export default function ProjectionPanel({ proj, upside, compact = false, notesOn = true }: { proj: Projection | null; upside: Upside[]; compact?: boolean; notesOn?: boolean }) {
  const carsRoom = proj ? 132 - (proj.sections.find((s) => s.id === "cars")?.projected ?? 132) : 0;
  return (
    <section className={panelCls}>
      <div className="flex items-center">
        <h2 className="text-base font-medium text-prose">Score projection</h2>
        {compact && (
          <Link href="/exams" className="ml-auto text-xs text-faint hover:text-prose">
            Details →
          </Link>
        )}
      </div>
      {proj ? (
        <>
          <p className="mt-2 text-3xl font-medium tabular-nums text-prose">
            {proj.total.projected}
            <span className="ml-2 text-base text-faint">
              {proj.total.low}–{proj.total.high}
            </span>
          </p>
          <p className="text-xs text-faint">
            From {proj.exams} full-length{proj.exams === 1 ? "" : "s"}
            {proj.aamc ? ` (${proj.aamc} AAMC)` : ""}
            {proj.daysLeft != null ? `, projected to test day in ${proj.daysLeft} days` : ""}. A rough guide, not a prediction.
          </p>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {proj.sections.map((s) => (
              <div key={s.id} className="rounded border border-line px-2 py-1.5 text-center">
                <p className="text-[11px]" style={{ color: sectionColor(s.id) }}>
                  {section(s.id)?.short}
                </p>
                <p className="text-lg tabular-nums text-prose">{s.projected}</p>
                <p className="text-[10px] tabular-nums text-faint">
                  {s.low}–{s.high}
                  {s.latest != null && s.latest !== s.projected ? ` · last ${s.latest}` : ""}
                </p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-faint">
          Log a full-length with all four section scores in{" "}
          <Link href="/exams" className="underline hover:text-prose">
            Exams
          </Link>{" "}
          to see a projected range.
        </p>
      )}
      {!compact && (
        <div className="mt-4">
          <p className={labelCls}>Where the points are</p>
          {upside.length ? (
            <ol className="mt-2 space-y-1.5">
              {upside.map((u, i) => (
                <li key={u.topic_id} className="flex items-start gap-2 text-sm">
                  <span className="w-4 shrink-0 text-right text-xs tabular-nums text-faint">{i + 1}</span>
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(u.section) }} />
                  <Link href={notesOn ? `/topics/${u.topic_id}` : `/weak#${u.topic_id}`} className="min-w-0 flex-1 text-subtle hover:text-prose">
                    {u.name}
                    {u.why.length > 0 && <span className="block text-[11px] text-faint">{u.why.join(" · ")}</span>}
                  </Link>
                  <span className="shrink-0 text-xs text-faint">{u.impact >= 2.5 ? "High" : u.impact >= 1.5 ? "Medium" : "Low"}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-sm text-faint">Rate topics or log practice to rank them.</p>
          )}
          {carsRoom >= 3 && <p className="mt-2 text-xs text-faint">CARS has {carsRoom} points of room: daily timed passages are the steadiest way to move it.</p>}
          <p className="mt-2 text-[11px] text-faint">Ranked by topic weakness × how far each section is from 132.</p>
        </div>
      )}
    </section>
  );
}
