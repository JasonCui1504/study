import { run } from "../../../../lib/db";
import { examFields, linkAamc } from "../../../../lib/exam-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = examFields(await body(request));
  await run("UPDATE exams SET date = ?, name = ?, kind = ?, cp = ?, cars = ?, bb = ?, ps = ?, reviewed = ?, notes = ? WHERE id = ?", [
    f.date,
    f.name,
    f.kind,
    f.cp,
    f.cars,
    f.bb,
    f.ps,
    f.reviewed,
    f.notes,
    id(p.id),
  ]);
  await linkAamc(id(p.id), f.aamc_id, f.date);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("UPDATE mistakes SET exam_id = NULL WHERE exam_id = ?", [id(p.id)]);
  await run("UPDATE aamc_materials SET exam_id = NULL WHERE exam_id = ?", [id(p.id)]);
  await run("DELETE FROM exams WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
