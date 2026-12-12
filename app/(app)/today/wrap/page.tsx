import type { Metadata } from "next";
import Link from "next/link";
import CheckinPanel from "../../../components/CheckinForm";
import PlanPreview from "../../../components/PlanPreview";
import StudySession from "../../../components/StudySession";
import TaskList from "../../../components/TaskList";
import { burnoutWarning, checkinsBetween } from "../../../../lib/checkin";
import { gate } from "../../../../lib/gate";
import { getOpenSession } from "../../../../lib/open-session";
import { isStudy } from "../../../../lib/planner";
import { tasksBetween, today } from "../../../../lib/queries";
import { progressByDay, TARGET_KEYS } from "../../../../lib/sprint";
import { addDays, hm, niceDate } from "../../../../lib/time";
import { labelCls, panelCls } from "../../../ui";
import MoveAll from "./MoveAll";

export const metadata: Metadata = { title: "Wrap up the day" };
export const dynamic = "force-dynamic";

/**
 * The end of the day on one page: what got done, what's left (tick it off or
 * move it to tomorrow), the check-in, and a look at tomorrow.
 */
export default async function WrapPage() {
  const settings = await gate("today");
  const f = settings.features;
  const t = today(settings);
  const tomorrow = addDays(t, 1);
  const [open, tasks, next, [progress], checkins] = await Promise.all([
    getOpenSession(),
    f.schedule ? tasksBetween(t, t) : [],
    f.schedule ? tasksBetween(tomorrow, tomorrow) : [],
    progressByDay(t, t),
    f.checkin ? checkinsBetween(addDays(t, -3), t) : [],
  ]);
  const study = tasks.filter((x) => isStudy(x.kind));
  const done = study.filter((x) => x.done);
  const left = study.filter((x) => !x.done);
  const targets = f.targets ? TARGET_KEYS.filter((k) => settings.targets[k.id] > 0) : [];
  const fmt = (id: (typeof TARGET_KEYS)[number]["id"], v: number) => (id === "minutes" ? hm(v) : String(v));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className={labelCls}>{niceDate(t, { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="mt-1 text-2xl font-medium text-prose">Wrap up the day</h1>
        <p className="text-sm text-faint">Tick off what you finished, move what&apos;s left to tomorrow, then check in.</p>
      </div>

      {f.timer && open && (
        <div className="space-y-2">
          <p className="text-sm text-subtle">Your timer is still running. End it so today&apos;s time counts.</p>
          <StudySession open={open} />
        </div>
      )}

      <section className={panelCls}>
        <p className="text-xl font-medium text-prose">
          {hm(progress.minutes)} studied
          {study.length > 0 && (
            <span className="text-faint">
              {" "}
              · {done.length}/{study.length} study blocks done
            </span>
          )}
        </p>
        {targets.length > 0 && (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {targets.map((k) => {
              const met = progress[k.id] >= settings.targets[k.id];
              return (
                <li key={k.id} className={`rounded border px-3 py-2 ${met ? "border-[#4a7c59]/60 bg-[#4a7c59]/10" : "border-line"}`}>
                  <p className="text-[11px] text-faint">{k.label}</p>
                  <p className="text-sm tabular-nums text-prose">
                    {fmt(k.id, progress[k.id])} <span className="text-faint">/ {fmt(k.id, settings.targets[k.id])}</span>
                    {met && <span className="ml-1 text-[#4a7c59]">✓</span>}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {done.length > 0 && (
          <ul className="mt-3 space-y-0.5 text-sm text-subtle">
            {done.map((x) => (
              <li key={x.id}>
                <span className="text-[#4a7c59]">✓</span> {x.title}
              </li>
            ))}
          </ul>
        )}
      </section>

      {f.schedule && (
        <section className={panelCls}>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-base font-medium text-prose">Still open</h2>
            {left.length > 1 && <MoveAll ids={left.map((x) => x.id)} date={tomorrow} />}
          </div>
          {left.length ? (
            <>
              <p className="text-xs text-faint">Tick off anything you finished. Whatever&apos;s left can move to tomorrow, as &ldquo;any time&rdquo;.</p>
              <TaskList tasks={left} sessionOpen details moveTo={tomorrow} />
            </>
          ) : (
            <p className="py-2 text-sm text-faint">{study.length ? "Nothing left. Every study block is done. 🎉" : "No study blocks were on today's schedule."}</p>
          )}
        </section>
      )}

      {f.checkin && (
        <CheckinPanel
          date={t}
          today={checkins.find((c) => c.date === t) ?? null}
          yesterday={checkins.find((c) => c.date === addDays(t, -1)) ?? null}
          warning={burnoutWarning(checkins, t)}
        />
      )}

      {f.schedule && (
        <section className={panelCls}>
          <div className="mb-2 flex items-center">
            <h2 className="text-base font-medium text-prose">Tomorrow</h2>
            <Link href="/schedule" className="ml-auto text-xs text-faint hover:text-prose">
              Edit in Schedule →
            </Link>
          </div>
          <PlanPreview
            tasks={next}
            href="/schedule"
            showNext={false}
            empty={
              <>
                Nothing planned for tomorrow yet.{" "}
                <Link href="/schedule" className="underline hover:text-prose">
                  Add blocks in Schedule
                </Link>
              </>
            }
          />
        </section>
      )}
    </div>
  );
}
