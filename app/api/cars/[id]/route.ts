import { run } from "../../../../lib/db";
import { carsFields } from "../../../../lib/practice-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = carsFields(await body(request));
  await run("UPDATE cars_passages SET date = ?, source = ?, title = ?, discipline = ?, questions = ?, correct = ?, seconds = ?, notes = ? WHERE id = ?", [
    f.date, f.source, f.title, f.discipline, f.questions, f.correct, f.seconds, f.notes, id(p.id),
  ]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("DELETE FROM cars_passages WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
