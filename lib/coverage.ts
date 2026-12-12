import { all, one } from "./db";
import { TOPICS } from "./outline";

// Which outline topics you've touched at all. A topic counts as touched once any
// of these is tagged with it: a timer session, a finished schedule block, a
// logged question set, a bank question you answered, a mistake, a flashcard
// you've reviewed, or its Outline "reviewed" tick or topic notes. Rating your
// confidence alone doesn't count. The CARS topics are skills practised together,
// so they all count once any CARS passage is logged.

export type Coverage = {
  touched: Set<string>;
  /** Topics with an unfinished block coming up: topic → the first date. */
  planned: Map<string, string>;
};

export async function topicCoverage(today: string): Promise<Coverage> {
  const [rows, planned, cars] = await Promise.all([
    all<{ topic_id: string }>(
      `SELECT topic_id FROM sessions WHERE topic_id IS NOT NULL
       UNION SELECT topic_id FROM tasks WHERE done = 1 AND topic_id IS NOT NULL
       UNION SELECT topic_id FROM practice_sets WHERE topic_id IS NOT NULL
       UNION SELECT q.topic_id FROM question_attempts a JOIN questions q ON q.id = a.question_id WHERE q.topic_id IS NOT NULL
       UNION SELECT topic_id FROM mistakes WHERE topic_id IS NOT NULL
       UNION SELECT topic_id FROM cards WHERE topic_id IS NOT NULL AND reps > 0
       UNION SELECT topic_id FROM topic_ratings WHERE content_done = 1 OR notes != ''`
    ),
    all<{ topic_id: string; d: string }>("SELECT topic_id, MIN(date) AS d FROM tasks WHERE done = 0 AND date >= ? AND topic_id IS NOT NULL GROUP BY topic_id", [today]),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM cars_passages"),
  ]);
  const touched = new Set(rows.map((r) => r.topic_id));
  if (Number(cars?.n)) for (const t of TOPICS) if (t.section === "cars") touched.add(t.id);
  return { touched, planned: new Map(planned.map((p) => [p.topic_id, p.d])) };
}
