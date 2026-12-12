import type { Metadata } from "next";
import Link from "next/link";
import PracticeTabs from "../../components/PracticeTabs";
import RebuildPlan from "../../components/RebuildPlan";
import { topicCoverage } from "../../../lib/coverage";
import { OUTLINE } from "../../../lib/outline";
import { today } from "../../../lib/queries";
import { SECTIONS, sectionColor, sectionShort } from "../../../lib/sections";
import { niceDate } from "../../../lib/time";
import { weakness } from "../../../lib/weakness";
import { labelCls, panelCls } from "../../ui";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Weak areas" };
export const dynamic = "force-dynamic";

// Every outline topic ranked by the combined weakness score (lib/weakness.ts).
// The planner uses the same score for content time and weak-topic reviews.

const barColor = (s: number) => (s >= 3.8 ? "#d95926" : s >= 3 ? "#c98500" : "#4a7c59");

export default async function WeakPage({ searchParams }: { searchParams: Promise<{ section?: string; all?: string; view?: string }> }) {
  const q = await searchParams;
  const settings = await gate("weak");
  const f = settings.features;
  const t = today(settings);
  const [scored, cov] = await Promise.all([weakness(t), topicCoverage(t)]);
  const list = scored.filter((w) => !q.section || w.section === q.section);
  const untouchedView = q.view === "untouched";
  const untouched = list.filter((w) => !cov.touched.has(w.topic_id));
  const evidence = (w: (typeof list)[number]) => w.confidence || w.answered || w.mistakes;
  const ranked = [...list].sort((a, b) => b.score - a.score || a.topic_id.localeCompare(b.topic_id));
  const shown = q.all ? ranked : ranked.filter(evidence);
  const hidden = ranked.length - shown.length;
  const cat = (id: string) => OUTLINE.find((c) => c.topics.some((t) => t.id === id));
  const link = (params: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ section: q.section, all: q.all, view: q.view, ...params }).filter((e): e is [string, string] => !!e[1]));
    return `/weak${p.size ? `?${p}` : ""}`;
  };

  return (
    <div>
      <PracticeTabs />
      <div className="space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto max-w-2xl">
            <h1 className="text-xl font-medium text-prose">Weak areas</h1>
            {untouchedView ? (
              <p className="text-sm text-faint">
                Outline topics you haven&apos;t touched yet. A topic counts once you&apos;ve studied it with the timer, finished a block on it, logged
                questions or a mistake on it, reviewed its cards, or ticked or written notes on it in the Outline.
              </p>
            ) : (
              <p className="text-sm text-faint">
                Each topic scored from 1 (strong) to 5 (weak) using your confidence rating, practice accuracy, recent mistakes and the section&apos;s
                full-length scores. Your study plan gives the weakest topics more time.
              </p>
            )}
          </div>
          {!untouchedView && (
            <RebuildPlan label="Rebuild plan with these" quiet confirmText="Rebuild your plan from today using these weak areas? Finished and hand-placed tasks stay." />
          )}
        </div>

        <div className="flex flex-wrap gap-1 text-sm">
          <Link href={link({ section: undefined })} className={`rounded px-3 py-1 ${!q.section ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}>
            All
          </Link>
          {SECTIONS.map((s) => (
            <Link key={s.id} href={link({ section: s.id })} className={`rounded px-3 py-1 ${q.section === s.id ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}>
              {s.short}
            </Link>
          ))}
          <span className="ml-auto flex gap-1">
            <Link href={link({ view: undefined })} className={`rounded px-3 py-1 ${!untouchedView ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}>
              Ranked
            </Link>
            <Link href={link({ view: "untouched" })} className={`rounded px-3 py-1 ${untouchedView ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}>
              Not touched yet <span className="tabular-nums text-faint">{untouched.length}</span>
            </Link>
          </span>
        </div>

        {untouchedView ? (
          <Untouched
            topics={untouched}
            total={list.length}
            planned={cov.planned}
            bySection={q.section ? null : SECTIONS.map((s) => ({ ...s, total: scored.filter((w) => w.section === s.id).length, left: scored.filter((w) => w.section === s.id && !cov.touched.has(w.topic_id)).length }))}
            schedule={f.schedule}
            notes={f.notes}
          />
        ) : (
        <>
        {shown.length ? (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {shown.map((w) => {
              const c = cat(w.topic_id);
              return (
                <li key={w.topic_id} id={w.topic_id} className="scroll-mt-32 px-4 py-3 target:bg-lift/60">
                  <div className="flex items-start gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(w.section) }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-prose">{w.name}</p>
                      <p className="text-[11px] text-faint">
                        {w.topic_id} · {c?.name}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-faint">
                        <span>Confidence {w.confidence ? `${w.confidence}/5` : "not rated"}</span>
                        <span>{w.answered ? `${Math.round((w.correct / w.answered) * 100)}% on ${w.answered} ${w.answered === 1 ? "question" : "questions"}` : "no questions yet"}</span>
                        {w.mistakes > 0 && <span>{w.mistakes} {w.mistakes === 1 ? "mistake" : "mistakes"} in 60 days</span>}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11px]">
                        <Link href={`/practice/run?mode=all&topic=${w.topic_id}&shuffle=1`} className="text-subtle underline-offset-2 hover:text-prose hover:underline">
                          Practice questions
                        </Link>
                        <Link href={`/review?topic=${w.topic_id}&mode=cram`} className="text-subtle underline-offset-2 hover:text-prose hover:underline">
                          Cram cards
                        </Link>
                        {w.mistakes > 0 && (
                          <Link href={`/mistakes?topic=${w.topic_id}`} className="text-subtle underline-offset-2 hover:text-prose hover:underline">
                            Mistakes
                          </Link>
                        )}
                        <Link href={`/outline#${w.topic_id}`} className="text-subtle underline-offset-2 hover:text-prose hover:underline">
                          Rate
                        </Link>
                      </div>
                    </div>
                    <div className="w-16 shrink-0 text-right sm:w-24">
                      <p className="text-sm tabular-nums text-prose">{w.score.toFixed(1)}</p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lift">
                        <div className="h-full rounded-full" style={{ width: `${((w.score - 1) / 4) * 100}%`, background: barColor(w.score) }} />
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={`${panelCls} text-sm text-faint`}>
            Nothing to rank yet. Rate topics in{" "}
            <Link href="/outline" className="underline hover:text-prose">
              Outline
            </Link>
            , log{" "}
            <Link href="/practice" className="underline hover:text-prose">
              practice sets
            </Link>{" "}
            tagged with topics, or answer questions from the bank.
          </div>
        )}
        {hidden > 0 && (
          <p className={`${labelCls} normal-case tracking-normal`}>
            {hidden} {hidden === 1 ? "topic has" : "topics have"} no ratings, questions or mistakes yet.{" "}
            <Link href={link({ all: "1" })} className="underline hover:text-prose">
              Show them
            </Link>
          </p>
        )}
        </>
        )}
      </div>
    </div>
  );
}

const actionCls = "text-subtle underline-offset-2 hover:text-prose hover:underline";

/** Outline topics with nothing logged against them yet, grouped by category in outline order. */
function Untouched({
  topics,
  total,
  planned,
  bySection,
  schedule,
  notes,
}: {
  topics: { topic_id: string; name: string; section: string; confidence: number }[];
  total: number;
  planned: Map<string, string>;
  bySection: { id: string; short: string; total: number; left: number }[] | null;
  schedule: boolean;
  notes: boolean;
}) {
  const ids = new Set(topics.map((t) => t.topic_id));
  const groups = OUTLINE.map((c) => ({ ...c, topics: c.topics.filter((t) => ids.has(t.id)) })).filter((c) => c.topics.length);
  const byId = new Map(topics.map((t) => [t.topic_id, t]));
  return (
    <div className="space-y-4">
      <p className="text-sm text-subtle">
        {total - topics.length} of {total} topics touched{topics.length ? ` · ${topics.length} to go` : ""}.
      </p>
      {bySection && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {bySection.map((s) => (
            <li key={s.id} className="rounded border border-line bg-surface px-3 py-2">
              <p className="flex items-center gap-1.5 text-[11px] text-faint">
                <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(s.id) }} />
                {s.short}
              </p>
              <p className="text-sm tabular-nums text-prose">
                {s.total - s.left}/{s.total} <span className="text-faint">touched</span>
              </p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lift">
                <div className="h-full rounded-full" style={{ width: `${s.total ? ((s.total - s.left) / s.total) * 100 : 0}%`, background: sectionColor(s.id) }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {groups.length ? (
        <div className="space-y-4">
          {groups.map((c) => (
            <section key={c.id}>
              <h2 className="mb-1 text-xs text-faint">
                <span className="text-subtle">{c.id}</span> · {c.name} · {sectionShort(c.section)}
              </h2>
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {c.topics.map((tp) => {
                  const w = byId.get(tp.id)!;
                  const when = planned.get(tp.id);
                  return (
                    <li key={tp.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(c.section) }} />
                      <span className="min-w-0 flex-1 text-sm text-prose">
                        {tp.name}
                        {(when || w.confidence > 0) && (
                          <span className="block text-[11px] text-faint">
                            {[when && `planned ${niceDate(when)}`, w.confidence > 0 && `you rated it ${w.confidence}/5`].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 gap-3 text-[11px]">
                        {schedule && !when && (
                          <Link href={`/schedule?topic=${tp.id}`} className={actionCls}>
                            Schedule it
                          </Link>
                        )}
                        {notes && (
                          <Link href={`/topics/${tp.id}`} className={actionCls}>
                            Notes
                          </Link>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className={`${panelCls} text-sm text-faint`}>Every topic here has been touched at least once. 🎉</div>
      )}
    </div>
  );
}
