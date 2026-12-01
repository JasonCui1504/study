import { run } from "../../../../lib/db";
import { practiceSetFields } from "../../../../lib/practice-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = practiceSetFields(await body(request));
  await run("UPDATE practice_sets SET date = ?, source = ?, section = ?, topic_id = ?, total = ?, correct = ?, minutes = ?, notes = ? WHERE id = ?", [
    f.date, f.source, f.section, f.topic_id, f.total, f.correct, f.minutes, f.notes, id(p.id),
  ]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("DELETE FROM practice_sets WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
