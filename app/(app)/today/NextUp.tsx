"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startSession } from "../../components/StudySession";
import { useFeatures } from "../../components/AppConfig";
import TaskNotes from "../../components/TaskNotes";
import { btnCls, errMsg, labelCls } from "../../ui";

export type Step = {
  key: string;
  label: string;
  detail: string;
  /** The block's own notes from the Schedule. */
  notes?: string;
  done: boolean;
  href?: string;
  action?: string;
  task?: { id: number; section: string; topic_id: string | null };
};

/** The big "what now" card: the first unfinished block with one button to start it. */
export default function NextUp({ step, sessionOpen, planned }: { step: Step | null; sessionOpen: boolean; planned: boolean }) {
  const router = useRouter();
  const features = useFeatures();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!step && !planned)
    return (
      <div className="rounded-lg border border-line bg-surface p-5">
        <p className={labelCls}>Next up</p>
        <p className="mt-1 text-xl font-medium text-prose">Nothing on today&apos;s schedule yet.</p>
        <p className="mt-1 text-sm text-faint">
          <Link href="/schedule" className="underline hover:text-prose">
            Add today&apos;s blocks in Schedule
          </Link>{" "}
          and the first one shows here with a Start button.
        </p>
      </div>
    );

  if (!step)
    return (
      <div className="rounded-lg border border-accent/60 bg-accent-dim/40 p-5">
        <p className={labelCls}>Next up</p>
        <p className="mt-1 text-2xl font-medium text-prose">Everything for today is done. 🎉</p>
        <p className="text-sm text-faint">
          Rest up.{" "}
          <Link href="/today/wrap" className="underline hover:text-prose">
            Wrap up the day
          </Link>{" "}
          to check in and see tomorrow.
        </p>
      </div>
    );

  async function start() {
    setBusy(true);
    setError("");
    try {
      if (step!.task && features.timer && !sessionOpen) await startSession({ task_id: step!.task.id, section: step!.task.section, topic_id: step!.task.topic_id });
      if (step!.href) router.push(step!.href);
      else router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  const label = step.task ? (features.timer && !sessionOpen ? "▶ Start now" : step.href ? "Open" : null) : step.action ?? "Go";
  return (
    <div className="rounded-lg border border-accent/60 bg-accent-dim/40 p-5">
      <p className={labelCls}>Next up</p>
      <div className="mt-1 flex flex-wrap items-center gap-4">
        <div className="mr-auto min-w-0">
          <p className="text-2xl font-medium text-prose">{step.label}</p>
          <p className="text-sm text-subtle">{step.detail}</p>
          {step.notes && step.task && <TaskNotes key={step.notes} id={step.task.id} notes={step.notes} done={false} large />}
        </div>
        {label &&
          (step.task ? (
            <button onClick={start} disabled={busy} className={`${btnCls} px-6 py-3 text-base`}>
              {label}
            </button>
          ) : (
            <Link href={step.href ?? "/"} className={`${btnCls} px-6 py-3 text-base`}>
              {label} →
            </Link>
          ))}
      </div>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
