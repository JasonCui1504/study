import { one, run } from "../../../lib/db";
import { aamcFields } from "../../../lib/practice-fields";
import { body, route } from "../../../lib/route";

export const POST = route(async (request) => {
  const f = aamcFields(await body(request));
  const last = await one<{ s: number | null }>("SELECT MAX(sort) AS s FROM aamc_materials");
  const rs = await run("INSERT INTO aamc_materials (name, kind, section, sort, done, done_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id", [
    f.name, f.kind, f.section, Number(last?.s ?? 0) + 1, f.done, f.done_date, f.notes,
  ]);
  return Response.json({ id: Number(rs.rows[0].id) }, { status: 201 });
});
