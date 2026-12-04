import type { Metadata } from "next";
import Link from "next/link";
import CheckinPanel from "../../components/CheckinForm";
import LogisticsChecklist from "../../components/LogisticsChecklist";
import ResourcesPanel from "../../components/ResourcesPanel";
import Scorecard from "../../components/Scorecard";
import StudySession from "../../components/StudySession";
import TaskList from "../../components/TaskList";
import { burnoutWarning, checkinsBetween } from "../../../lib/checkin";
import { gate } from "../../../lib/gate";
import { getOpenSession } from "../../../lib/open-session";
import { isStudy, KIND_LABELS, type TaskKind } from "../../../lib/planner";
import { cardCounts, tasksBetween, today } from "../../../lib/queries";
import { dueMistakeCount } from "../../../lib/requiz";
import { sectionShort } from "../../../lib/sections";
import { progressByDay } from "../../../lib/sprint";
import { addDays, daysBetween, hm, niceDate } from "../../../lib/time";
import { labelCls, panelCls } from "../../ui";
import NextUp, { type Step } from "./NextUp";

export const metadata: Metadata = { title: "Today" };
export const dynamic = "force-dynamic";

/**
 * The day in order: cards, mistake re-quiz, the plan's blocks, CARS and
 * question targets, then the evening check-in. "Next up" is the first
 * unfinished step, with one button to start it.
 */
export default async function TodayPage() {
  const settings = await gate("today");
  const f = settings.features;
  const t = today(settings);
  const [open, cards, quizDue, tasks, progress, checkins] = await Promise.all([
    getOpenSession(),
    f.flashcards ? cardCounts(settings) : null,
    f.requiz && f.mistakes ? dueMistakeCount(t) : 0,
    f.schedule ? tasksBetween(t, t) : [],
    progressByDay(addDays(t, -13), t),
    f.checkin ? checkinsBetween(addDays(t, -3), t) : [],
  ]);
  const now = progress[progress.length - 1];
  const tg = settings.targets;
  const todayCheckin = checkins.find((c) => c.date === t) ?? null;
  const yesterdayCheckin = checkins.find((c) => c.date === addDays(t, -1)) ?? null;
  const daysLeft = settings.exam_date ? daysBetween(t, settings.exam_date) : null;

  const steps: Step[] = [];
  if (cards) {
    const left = cards.due + cards.newAvailable;
    steps.push({
      key: "cards",
      label: "Flashcards",
      detail: left ? `${cards.due} due + ${cards.newAvailable} new · ${cards.reviewedToday} reviewed so far` : `All caught up · ${cards.reviewedToday} reviewed today`,
      done: left === 0,
      href: "/review",
      action: `Review ${left}`,
    });
  }
  if (f.requiz && f.mistakes)
    steps.push({ key: "requiz", label: "Mistake re-quiz", detail: quizDue ? `${quizDue} old mistakes due` : "Nothing due", done: quizDue === 0, href: "/mistakes/quiz", action: "Re-quiz" });
  const work = tasks.filter((x) => x.kind !== "cards" && isStudy(x.kind));
  for (const x of work)
    steps.push({
      key: `task:${x.id}`,
      label: x.title,
      detail: `${hm(x.duration_min)} · ${sectionShort(x.section)} · ${KIND_LABELS[x.kind as TaskKind] ?? "Other"}${x.notes ? ` — ${x.notes}` : ""}`,
      done: !!x.done,
      task: { id: x.id, section: x.section, topic_id: x.topic_id },
      href: x.kind === "cars" && f.cars ? "/practice/cars" : undefined,
    });
  if (f.targets && f.cars && tg.cars > 0)
    steps.push({ key: "cars", label: "CARS passages", detail: `${now.cars} of ${tg.cars} today`, done: now.cars >= tg.cars, href: "/practice/cars", action: "Log CARS" });
  if (f.targets && (f.practice || f.qbank) && tg.questions > 0)
    steps.push({
      key: "questions",
      label: "Practice questions",
      detail: `${now.questions} of ${tg.questions} today`,
      done: now.questions >= tg.questions,
      href: f.qbank ? "/practice/questions" : "/practice",
      action: "Practise",
    });
  if (f.checkin) steps.push({ key: "checkin", label: "Evening check-in", detail: todayCheckin ? "Done" : "Sleep, energy, stress, one fix for tomorrow", done: !!todayCheckin, href: "/today#checkin", action: "Check in" });

  const next = steps.find((s) => !s.done) ?? null;
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className={labelCls}>{niceDate(t, { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="mt-1 text-2xl font-medium text-prose">
            Today{daysLeft != null && daysLeft > 0 && <span className="text-faint"> · {daysLeft} days to go</span>}
          </h1>
        </div>
        <p className="text-sm text-faint">
          {doneCount}/{steps.length} steps done
        </p>
      </div>

      <NextUp step={next} sessionOpen={!!open} />

      {f.timer && <StudySession open={open} />}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <div className="space-y-6">
          <section className={panelCls}>
            <h2 className="mb-2 text-base font-medium text-prose">The day, in order</h2>
            <ol className="divide-y divide-line">
              {steps.map((s, i) => (
                <li key={s.key} className={`flex items-start gap-3 py-2.5 ${s.done ? "opacity-55" : ""}`}>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${s.done ? "border-[#5fb877] bg-[#5fb877]/20 text-[#5fb877]" : s === next ? "border-accent text-prose" : "border-line text-faint"}`}
                  >
                    {s.done ? "✓" : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm text-prose ${s.done ? "line-through" : ""}`}>{s.label}</p>
                    <p className="line-clamp-2 text-xs text-faint">{s.detail}</p>
                  </div>
                  {s.href && !s.done && (
                    <Link href={s.href} className="shrink-0 rounded border border-line px-2 py-1 text-xs text-subtle hover:border-accent hover:text-prose">
                      {s.action ?? "Open"}
                    </Link>
                  )}
                </li>
              ))}
              {!steps.length && <li className="py-3 text-sm text-faint">Nothing to show: turn on Flashcards, Schedule or Daily targets in Settings.</li>}
            </ol>
            <p className="mt-2 border-t border-line pt-2 text-[11px] leading-relaxed text-faint">
              Built from: new cards per day and daily CARS / question targets in{" "}
              <Link href="/settings#targets" className="underline hover:text-prose">
                Settings
              </Link>
              , plus any study blocks on today in your{" "}
              <Link href="/schedule" className="underline hover:text-prose">
                Schedule
              </Link>
              .
            </p>
          </section>
          {f.schedule && work.length > 0 && (
            <section className={panelCls}>
              <div className="mb-2 flex items-center">
                <h2 className="text-base font-medium text-prose">Plan blocks</h2>
                <Link href="/schedule" className="ml-auto text-xs text-faint hover:text-prose">
                  Schedule →
                </Link>
              </div>
              <TaskList tasks={tasks} sessionOpen={!!open || !f.timer} />
            </section>
          )}
        </div>
        <div className="space-y-6">
          {f.targets && <Scorecard days={progress} targets={tg} />}
          {f.checkin && (
            <div id="checkin" className="scroll-mt-24">
              <CheckinPanel date={t} today={todayCheckin} yesterday={yesterdayCheckin} warning={burnoutWarning(checkins, t)} />
            </div>
          )}
          {f.taper && daysLeft != null && daysLeft >= 0 && daysLeft <= 21 && <LogisticsChecklist done={settings.logistics_done} daysLeft={daysLeft} />}
          {f.resources && <ResourcesPanel links={settings.links} />}
        </div>
      </div>
    </div>
  );
}
