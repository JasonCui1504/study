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
import { topicSuffix } from "../../../lib/outline";
import { isStudy } from "../../../lib/planner";
import { tasksBetween, today } from "../../../lib/queries";
import { sectionShort } from "../../../lib/sections";
import { progressByDay } from "../../../lib/sprint";
import { addDays, clock, daysBetween, hm, niceDate } from "../../../lib/time";
import { labelCls, panelCls } from "../../ui";
import NextUp, { type Step } from "./NextUp";

export const metadata: Metadata = { title: "Today" };
export const dynamic = "force-dynamic";

/**
 * Today's blocks from the Schedule, in order. "Next up" is the first unfinished
 * study block, with one button to start it. Nothing here is generated: what you
 * write on the Schedule is what shows.
 */
export default async function TodayPage() {
  const settings = await gate("today");
  const f = settings.features;
  const t = today(settings);
  const [open, tasks, progress, checkins] = await Promise.all([
    getOpenSession(),
    f.schedule ? tasksBetween(t, t) : [],
    progressByDay(addDays(t, -13), t),
    f.checkin ? checkinsBetween(addDays(t, -3), t) : [],
  ]);
  const tg = settings.targets;
  const todayCheckin = checkins.find((c) => c.date === t) ?? null;
  const yesterdayCheckin = checkins.find((c) => c.date === addDays(t, -1)) ?? null;
  const daysLeft = settings.exam_date ? daysBetween(t, settings.exam_date) : null;

  const nextTask = tasks.find((x) => !x.done && isStudy(x.kind));
  const next: Step | null = nextTask
    ? {
        key: `task:${nextTask.id}`,
        label: nextTask.title,
        detail: [nextTask.start_min != null ? clock(nextTask.start_min) : null, hm(nextTask.duration_min), sectionShort(nextTask.section)]
          .filter(Boolean)
          .join(" · ") + topicSuffix(nextTask),
        notes: nextTask.notes,
        done: false,
        task: { id: nextTask.id, section: nextTask.section, topic_id: nextTask.topic_id },
        href: nextTask.kind === "cards" && f.flashcards ? "/review" : nextTask.kind === "cars" && f.cars ? "/practice/cars" : undefined,
      }
    : null;
  const doneCount = tasks.filter((x) => x.done).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className={labelCls}>{niceDate(t, { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="mt-1 text-2xl font-medium text-prose">
            Today{daysLeft != null && daysLeft > 0 && <span className="text-faint"> · {daysLeft} days to go</span>}
          </h1>
        </div>
        {tasks.length > 0 && (
          <p className="text-sm text-faint">
            {doneCount}/{tasks.length} blocks done
          </p>
        )}
        <Link href="/today/wrap" className="rounded border border-line px-3 py-1.5 text-sm text-subtle transition-colors hover:border-faint hover:text-prose">
          Wrap up the day →
        </Link>
      </div>

      {f.schedule && settings.schedule_zone && (
        <p className="rounded-lg border border-[#d95926]/50 bg-[#d95926]/10 px-4 py-2.5 text-sm text-prose">
          Your time zone changed, and your blocks still show the old one&apos;s times.{" "}
          <Link href="/schedule" className="underline">
            Adjust them
          </Link>
        </p>
      )}

      <NextUp step={next} sessionOpen={!!open} planned={tasks.length > 0} />

      {f.timer && <StudySession open={open} />}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <div className="space-y-6">
          <section className={panelCls}>
            <div className="mb-2 flex items-center">
              <h2 className="text-base font-medium text-prose">The day, in order</h2>
              {f.schedule && (
                <Link href="/schedule" className="ml-auto text-xs text-faint hover:text-prose">
                  Edit in Schedule →
                </Link>
              )}
            </div>
            {f.schedule ? (
              <TaskList
                tasks={tasks}
                sessionOpen={!!open || !f.timer}
                details
                empty={
                  <span>
                    Nothing on today&apos;s schedule.{" "}
                    <Link href="/schedule" className="underline hover:text-prose">
                      Add today&apos;s blocks in Schedule
                    </Link>{" "}
                    and they&apos;ll show here in order.
                  </span>
                }
              />
            ) : (
              <p className="py-3 text-sm text-faint">
                Turn on Schedule in{" "}
                <Link href="/settings" className="underline hover:text-prose">
                  Settings
                </Link>{" "}
                to plan your day here.
              </p>
            )}
          </section>
        </div>
        <div className="space-y-6">
          {f.targets && <Scorecard days={progress} targets={tg} />}
          {f.checkin && (
            <div id="checkin" className="scroll-mt-24">
              <CheckinPanel date={t} today={todayCheckin} yesterday={yesterdayCheckin} warning={burnoutWarning(checkins, t)} />
            </div>
          )}
          {f.taper && daysLeft != null && daysLeft >= 0 && daysLeft <= 21 && <LogisticsChecklist done={settings.logistics_done} daysLeft={daysLeft} />}
        </div>
      </div>

      {f.resources && <ResourcesPanel links={settings.links} />}
    </div>
  );
}
