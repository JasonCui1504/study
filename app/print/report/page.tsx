import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { gate } from "../../../lib/gate";
import { today as todayOf } from "../../../lib/queries";
import { buildReport, change, checkinAverages, pct, RANGE_PRESETS, rangeLabel, reportText, resolveRange } from "../../../lib/report";
import { sectionColor, sectionShort } from "../../../lib/sections";
import { requireUser } from "../../../lib/session-user";
import { hm, niceDate } from "../../../lib/time";
import ReportActions from "./ReportActions";
import ReportChart from "./ReportChart";

export const metadata: Metadata = { title: "Study report" };
export const dynamic = "force-dynamic";

// A study report for any date range: time, plan, cards, questions, sections,
// exams, mistakes, what to focus on next and check-ins, each compared with the
// period just before. White and letter-sized so "Save as PDF" makes a clean file;
// "Copy as text" gives the same report for a message or notes.

const short = (d: string) => niceDate(d, { month: "short", day: "numeric" });

export default async function PrintReport({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  await requireUser();
  const settings = await gate("stats");
  const f = settings.features;
  const t = todayOf(settings);
  const range = await resolveRange(t, await searchParams);
  const r = await buildReport(settings, t, range.from, range.to);
  const text = reportText(r, f);
  const anything = r.time.minutes || r.cards.reviews || r.questions.total || r.exams.length || r.mistakes.total || r.checkins.length;

  const tiles: { label: string; value: string; sub?: string | null }[] = [
    { label: "Study time", value: hm(r.time.minutes), sub: change(r.time.minutes, r.time.prev, hm) },
    {
      label: "Days studied",
      value: `${r.time.daysStudied} / ${r.days}`,
      sub: r.time.daysStudied ? `${hm(r.time.minutes / r.time.daysStudied)} per study day` : null,
    },
    ...(r.plan ? [{ label: "Plan followed", value: pct(r.plan.studiedOnPlanned, r.plan.planned), sub: `${r.plan.done} of ${r.plan.tasks} blocks done` }] : []),
    ...(f.flashcards
      ? [{ label: "Card reviews", value: r.cards.reviews.toLocaleString("en-US"), sub: r.cards.matureReviews ? `${pct(r.cards.recalled, r.cards.matureReviews)} recalled` : change(r.cards.reviews, r.cards.prev) }]
      : []),
    { label: "Questions", value: r.questions.total.toLocaleString("en-US"), sub: r.questions.total ? `${pct(r.questions.correct, r.questions.total)} correct` : change(r.questions.total, r.questions.prev) },
    ...(f.cars && r.cars.passages
      ? [{ label: "CARS passages", value: String(r.cars.passages), sub: `${pct(r.cars.correct, r.cars.questions)} correct${r.cars.seconds ? ` · ${Math.round(r.cars.seconds / r.cars.passages / 60)} min each` : ""}` }]
      : []),
  ];
  const sectionRows = r.sections.filter((s) => s.minutes || s.questions || s.mistakes);
  const checkAvg = checkinAverages(r.checkins);
  const notes = r.checkins.filter((c) => c.win.trim() || c.fix.trim()).slice(-10);

  const presetHref = (id: string) => `/print/report?range=${id}`;
  const btn = (on: boolean) => `rounded px-2 py-0.5 ${on ? "bg-[#111] text-white" : "text-[#555] hover:text-black"}`;

  return (
    <div className="min-h-screen flex-1 bg-[#e9ecea] text-[#111] print:bg-white">
      <style>{`
        @page { size: letter; margin: 0.5in; }
        @media print {
          /* The app's dark color-scheme would paint the PDF's page margins dark. */
          html { color-scheme: light; }
          html, body { background: #fff !important; }
        }
      `}</style>

      <div className="sticky top-0 z-10 border-b border-[#cfd5d2] bg-white/95 px-4 py-3 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[8.5in] flex-wrap items-center gap-2 text-sm">
          <Link href="/stats" className="text-[#555] hover:text-black">
            ← Back
          </Link>
          <span className="mx-1 text-[#bbb]">|</span>
          {RANGE_PRESETS.map((p) => (
            <Link key={p.id} href={presetHref(p.id)} className={btn(range.preset === p.id)}>
              {p.label}
            </Link>
          ))}
          <ReportActions text={text} />
        </div>
        <form action="/print/report" className="mx-auto mt-2 flex max-w-[8.5in] flex-wrap items-center gap-2 text-xs text-[#555]">
          <span>Or pick dates:</span>
          <input type="date" name="from" defaultValue={r.from} max={t} className="rounded border border-[#ccc] px-1.5 py-0.5 text-[#111]" aria-label="From" />
          <span>to</span>
          <input type="date" name="to" defaultValue={r.to} max={t} className="rounded border border-[#ccc] px-1.5 py-0.5 text-[#111]" aria-label="To" />
          <button className={`${btn(range.preset == null)} border border-[#ccc]`}>Show</button>
          <span className="ml-auto hidden sm:inline">
            In the print dialog choose <b>Save as PDF</b>.
          </span>
        </form>
      </div>

      <article className="mx-auto my-6 max-w-[8.5in] bg-white px-5 py-6 text-[13px] leading-snug shadow-sm sm:px-[0.6in] sm:py-[0.5in] print:m-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-1 border-b-2 border-[#111] pb-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">MCAT study report</h1>
            <p className="text-[#555]">
              {rangeLabel(r.from, r.to)} · {r.days} day{r.days === 1 ? "" : "s"}
            </p>
          </div>
          <p className="ml-auto text-right text-xs text-[#666]">
            {r.daysToExam != null && (
              <>
                Exam in <b className="text-[#111]">{r.daysToExam} days</b> ({niceDate(r.examDate!, { month: "short", day: "numeric", year: "numeric" })})
                <br />
              </>
            )}
            Made {niceDate(t, { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </header>

        {!anything ? (
          <p className="py-10 text-center text-[#666]">Nothing was logged between these dates. Pick other dates above.</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 print:grid-cols-3">
              {tiles.map((x) => (
                <div key={x.label} className="break-inside-avoid rounded border border-[#dde1df] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-widest text-[#666]">{x.label}</p>
                  <p className="text-xl tabular-nums">{x.value}</p>
                  {x.sub && <p className="text-[11px] text-[#666]">{x.sub}</p>}
                </div>
              ))}
            </div>
            <p className="-mt-3 text-[11px] text-[#777]">
              “vs before” compares with the {r.days} day{r.days === 1 ? "" : "s"} before ({rangeLabel(r.prevFrom, r.prevTo)}).
            </p>

            {r.time.minutes > 0 && (
              <Section title={`Study time per ${r.chart.unit}`} aside={r.time.bestDay ? `Best day: ${short(r.time.bestDay.date)}, ${hm(r.time.bestDay.minutes)}` : undefined}>
                <ReportChart chart={r.chart} />
              </Section>
            )}

            {sectionRows.length > 0 && (
              <Section title="By section">
                <table className="w-full tabular-nums">
                  <thead>
                    <tr className="border-b border-[#ccc] text-left text-[11px] uppercase tracking-wide text-[#666]">
                      <th className="py-1 font-normal">Section</th>
                      <th className="py-1 text-right font-normal">Time</th>
                      <th className="py-1 text-right font-normal">Share</th>
                      <th className="py-1 text-right font-normal">Questions</th>
                      <th className="py-1 text-right font-normal">Correct</th>
                      {f.mistakes && <th className="py-1 text-right font-normal">Mistakes</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sectionRows.map((s) => (
                      <tr key={s.id} className="border-b border-[#eee]">
                        <td className="py-1">
                          <span className="mr-1.5 inline-block h-2 w-2 rounded-full print:[print-color-adjust:exact]" style={{ background: sectionColor(s.id) }} />
                          {s.label}
                        </td>
                        <td className="py-1 text-right">{hm(s.minutes)}</td>
                        <td className="py-1 text-right text-[#666]">{pct(s.minutes, r.time.minutes)}</td>
                        <td className="py-1 text-right">{s.questions || "—"}</td>
                        <td className="py-1 text-right">{s.questions ? pct(s.correct, s.questions) : "—"}</td>
                        {f.mistakes && <td className="py-1 text-right">{s.mistakes || "—"}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {f.cars && r.cars.passages > 0 && <p className="mt-1 text-[11px] text-[#777]">CARS questions include the {r.cars.passages} logged passage{r.cars.passages === 1 ? "" : "s"}.</p>}
              </Section>
            )}

            {f.exams && (r.exams.length > 0 || r.projection) && (
              <Section
                title="Exams"
                aside={r.projection ? `Projected now: ${r.projection.total.low}–${r.projection.total.high}` : undefined}
              >
                {r.exams.length ? (
                  <table className="w-full tabular-nums">
                    <thead>
                      <tr className="border-b border-[#ccc] text-left text-[11px] uppercase tracking-wide text-[#666]">
                        <th className="py-1 font-normal">Date</th>
                        <th className="py-1 font-normal">Exam</th>
                        {["C/P", "CARS", "B/B", "P/S"].map((h) => (
                          <th key={h} className="py-1 text-right font-normal">
                            {h}
                          </th>
                        ))}
                        <th className="py-1 text-right font-normal">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.exams.map((e, i) => (
                        <tr key={i} className="border-b border-[#eee]">
                          <td className="py-1 whitespace-nowrap">{short(e.date)}</td>
                          <td className="py-1">{e.name}</td>
                          {[e.cp, e.cars, e.bb, e.ps].map((v, j) => (
                            <td key={j} className="py-1 text-right">
                              {v ?? "—"}
                            </td>
                          ))}
                          <td className="py-1 text-right font-semibold">{e.total ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-[#666]">No exams taken in this period.</p>
                )}
              </Section>
            )}

            <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-2">
              {f.mistakes && r.mistakes.total > 0 && (
                <Section title={`Mistakes · ${r.mistakes.total}`}>
                  <ul>
                    {r.mistakes.byReason.map((m) => (
                      <li key={m.label} className="flex border-b border-[#eee] py-0.5">
                        {m.label}
                        <span className="ml-auto tabular-nums">{m.n}</span>
                      </li>
                    ))}
                  </ul>
                  {r.mistakes.topics.length > 0 && (
                    <p className="mt-2 text-[12px] text-[#444]">
                      <span className="text-[#666]">Most missed:</span> {r.mistakes.topics.map((x) => `${x.name} (${x.n})`).join(", ")}
                    </p>
                  )}
                </Section>
              )}
              {r.weak.length > 0 && (
                <Section title="Focus next" aside="as of today">
                  <ol className="list-decimal pl-4">
                    {r.weak.map((w) => (
                      <li key={w.topic_id} className="py-0.5">
                        {w.name} <span className="text-[#666]">· {sectionShort(w.section)}</span>
                        {w.why[0] && <span className="block text-[11px] text-[#666]">{w.why[0]}</span>}
                      </li>
                    ))}
                  </ol>
                </Section>
              )}
            </div>

            {r.checkins.length > 0 && (
              <Section
                title="Check-ins"
                aside={[
                  `${r.checkins.length} of ${r.days} days`,
                  checkAvg.sleep != null && `sleep ${checkAvg.sleep.toFixed(1)} h`,
                  checkAvg.energy != null && `energy ${checkAvg.energy.toFixed(1)}/5`,
                  checkAvg.stress != null && `stress ${checkAvg.stress.toFixed(1)}/5`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {notes.length > 0 ? (
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#ccc] text-left text-[11px] uppercase tracking-wide text-[#666]">
                        <th className="w-16 py-1 font-normal">Day</th>
                        <th className="py-1 font-normal">Win</th>
                        <th className="py-1 font-normal">Fix for tomorrow</th>
                      </tr>
                    </thead>
                    <tbody>
                      {notes.map((c) => (
                        <tr key={c.date} className="break-inside-avoid border-b border-[#eee] align-top">
                          <td className="py-1 whitespace-nowrap text-[#666]">{short(c.date)}</td>
                          <td className="py-1 pr-3">{c.win || "—"}</td>
                          <td className="py-1">{c.fix || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-[#666]">No wins or fixes written down.</p>
                )}
              </Section>
            )}
          </div>
        )}
      </article>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-2 flex flex-wrap items-baseline gap-x-3 border-b border-[#ccc] pb-0.5 text-[13px] font-semibold uppercase tracking-wide">
        {title}
        {aside && <span className="ml-auto text-[11px] font-normal normal-case tracking-normal text-[#666]">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}
