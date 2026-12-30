import { all, one } from "./db";
import { RETIRED, type QuizItem } from "./requiz-schedule";

export { INTERVALS, nextQuiz, RETIRED, type QuizItem } from "./requiz-schedule";

const DUE = `(m.question != '' OR m.images != '' OR m.question_id IS NOT NULL) AND m.quiz_step < ${RETIRED}
  AND COALESCE(m.quiz_due, date(m.date, '+1 day')) <= ?`;

export function dueMistakes(today: string, limit = 100): Promise<QuizItem[]> {
  return all<QuizItem>(
    `SELECT m.id, m.date, m.source, m.section, m.topic_id, m.reason, m.question, m.images, m.takeaway, m.quiz_step,
       q.stem, q.passage, q.choices, q.answer, q.explanation
     FROM mistakes m LEFT JOIN questions q ON q.id = m.question_id
     WHERE ${DUE} ORDER BY COALESCE(m.quiz_due, m.date), m.id LIMIT ?`,
    [today, limit]
  );
}

export async function dueMistakeCount(today: string): Promise<number> {
  return Number((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM mistakes m WHERE ${DUE}`, [today]))?.n ?? 0);
}

