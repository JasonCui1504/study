import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { today } from "../../../lib/queries";
import { getSettings } from "../../../lib/settings";
import MistakesClient, { type ExamOption, type Mistake } from "./MistakesClient";

export const metadata: Metadata = { title: "Mistake log" };
export const dynamic = "force-dynamic";

export default async function MistakesPage({ searchParams }: { searchParams: Promise<{ topic?: string; exam?: string }> }) {
  const { topic, exam } = await searchParams;
  const settings = await getSettings();
  const [mistakes, exams] = await Promise.all([
    all<Mistake>("SELECT * FROM mistakes ORDER BY date DESC, id DESC"),
    all<ExamOption>("SELECT id, name, date, reviewed FROM exams ORDER BY date DESC, id DESC"),
  ]);
  return <MistakesClient mistakes={mistakes} exams={exams} today={today(settings)} initialTopic={topic ?? ""} initialExam={exam ?? ""} />;
}
