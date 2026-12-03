import { one, run } from "../../../../../lib/db";
import { today } from "../../../../../lib/queries";
import { nextQuiz, RETIRED } from "../../../../../lib/requiz";
import { body, HttpError, id, route } from "../../../../../lib/route";
import { getSettings } from "../../../../../lib/settings";

/** Records a re-quiz answer ({ correct }) and schedules the mistake's next appearance. */
export const POST = route<{ id: string }>(async (request, p) => {
  const mid = id(p.id);
  const m = await one<{ quiz_step: number }>("SELECT quiz_step FROM mistakes WHERE id = ?", [mid]);
  if (!m) throw new HttpError(404, "Not found");
  const b = await body(request);
  const n = nextQuiz(Number(m.quiz_step), !!b.correct, today(await getSettings()));
  await run("UPDATE mistakes SET quiz_step = ?, quiz_due = ? WHERE id = ?", [n.step, n.due, mid]);
  return { step: n.step, due: n.due, retired: n.step >= RETIRED };
});
