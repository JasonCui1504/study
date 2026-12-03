import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { today } from "../../../lib/queries";
import Link from "next/link";
import { dueMistakeCount } from "../../../lib/requiz";
import MistakesClient, { type ExamOption, type Mistake } from "./MistakesClient";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Mistake log" };
export const dynamic = "force-dynamic";

export default async function MistakesPage({ searchParams }: { searchParams: Promise<{ topic?: string; exam?: string }> }) {
  const { topic, exam } = await searchParams;
  const settings = await gate("mistakes");
  const [mistakes, exams] = await Promise.all([
    all<Mistake>("SELECT * FROM mistakes ORDER BY date DESC, id DESC"),
    all<ExamOption>("SELECT id, name, date, reviewed FROM exams ORDER BY date DESC, id DESC"),
  ]);
  const due = settings.features.requiz ? await dueMistakeCount(today(settings)) : 0;
  return (
    <>
      {settings.features.requiz && (
        <Link
          href="/mistakes/quiz"
          className="mb-5 flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-subtle transition-colors hover:border-accent hover:text-prose"
        >
          <span className="text-lg">🔁</span>
          <span className="flex-1">{due ? `${due} ${due === 1 ? "mistake is" : "mistakes are"} due for a re-quiz` : "No mistakes due for re-quiz today"}</span>
          <span className="text-xs text-faint">Re-quiz →</span>
        </Link>
      )}
      <MistakesClient mistakes={mistakes} exams={exams} today={today(settings)} initialTopic={topic ?? ""} initialExam={exam ?? ""} />
    </>
  );
}
