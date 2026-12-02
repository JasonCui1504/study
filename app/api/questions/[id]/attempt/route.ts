import { one, run } from "../../../../../lib/db";
import { today } from "../../../../../lib/queries";
import { body, HttpError, id, int, route } from "../../../../../lib/route";
import { getSettings } from "../../../../../lib/settings";

/** Records an answer. `correct` is worked out here when the question has a key; self-graded otherwise. */
export const POST = route<{ id: string }>(async (request, p) => {
  const qid = id(p.id);
  const q = await one<{ answer: number | null }>("SELECT answer FROM questions WHERE id = ?", [qid]);
  if (!q) throw new HttpError(404, "Question not found");
  const b = await body(request);
  const chosen = int(b.chosen);
  const correct = q.answer != null && chosen != null ? Number(chosen === Number(q.answer)) : b.correct ? 1 : 0;
  const seconds = Math.max(0, Math.min(3600, int(b.seconds, 0)!));
  const settings = await getSettings();
  await run("INSERT INTO question_attempts (question_id, chosen, correct, seconds, local_date) VALUES (?, ?, ?, ?, ?)", [qid, chosen, correct, seconds, today(settings)]);
  return { correct: !!correct, answer: q.answer };
});
