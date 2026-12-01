import { run } from "../../../../lib/db";
import { aamcFields } from "../../../../lib/practice-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = aamcFields(await body(request));
  await run("UPDATE aamc_materials SET name = ?, kind = ?, section = ?, done = ?, done_date = ?, notes = ?, exam_id = CASE WHEN ? = 1 THEN exam_id END WHERE id = ?", [
    f.name, f.kind, f.section, f.done, f.done_date, f.notes, f.done, id(p.id),
  ]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("DELETE FROM aamc_materials WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
