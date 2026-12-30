import { run } from "../../../../lib/db";
import { dropUnused, questionMedia } from "../../../../lib/media-store";
import { QUESTION_COLS, questionArgs, questionFields } from "../../../../lib/practice-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const qid = id(p.id);
  const f = questionFields(await body(request));
  const before = await questionMedia(qid);
  const sets = QUESTION_COLS.split(", ").map((c) => `${c} = ?`).join(", ");
  await run(`UPDATE questions SET ${sets} WHERE id = ?`, [...questionArgs(f), qid]);
  await dropUnused(before);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  const qid = id(p.id);
  const before = await questionMedia(qid);
  await run("DELETE FROM questions WHERE id = ?", [qid]);
  await dropUnused(before);
  return { ok: true };
});
