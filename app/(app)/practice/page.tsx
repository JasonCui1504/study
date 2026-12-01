import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { today } from "../../../lib/queries";
import { getSettings } from "../../../lib/settings";
import PracticeClient, { type PracticeSet, type Tally } from "./PracticeClient";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const settings = await getSettings();
  const [sets, bank, cars] = await Promise.all([
    all<PracticeSet>("SELECT * FROM practice_sets ORDER BY date DESC, id DESC"),
    // Questions answered in the app's question bank count too.
    all<Tally & { date: string }>(
      `SELECT a.local_date AS date, q.section, q.topic_id, COUNT(*) AS total, SUM(a.correct) AS correct
       FROM question_attempts a JOIN questions q ON q.id = a.question_id GROUP BY a.local_date, q.section, q.topic_id`
    ),
    // CARS passages from the CARS log count toward the CARS section.
    all<{ date: string; total: number; correct: number }>("SELECT date, SUM(questions) AS total, SUM(correct) AS correct FROM cars_passages GROUP BY date"),
  ]);
  return (
    <PracticeClient
      sets={sets}
      bank={[
        ...bank.map((b) => ({ ...b, total: Number(b.total), correct: Number(b.correct) })),
        ...cars.map((c) => ({ date: c.date, section: "cars", topic_id: null, total: Number(c.total), correct: Number(c.correct) })),
      ]}
      today={today(settings)}
    />
  );
}
