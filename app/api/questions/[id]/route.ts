import { run } from "../../../../lib/db";
import { QUESTION_COLS, questionArgs, questionFields } from "../../../../lib/practice-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = questionFields(await body(request));
  const sets = QUESTION_COLS.split(", ").map((c) => `${c} = ?`).join(", ");
  await run(`UPDATE questions SET ${sets} WHERE id = ?`, [...questionArgs(f), id(p.id)]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("DELETE FROM questions WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
