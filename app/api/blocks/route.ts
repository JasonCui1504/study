import { all, run } from "../../../lib/db";
import { blockFields } from "../../../lib/block-fields";
import { body, route } from "../../../lib/route";

export const GET = route(async () => ({ blocks: await all("SELECT * FROM block_templates ORDER BY name") }));

export const POST = route(async (request) => {
  const f = blockFields(await body(request));
  // Editing a built-in block saves (or replaces) one override row for it.
  const rs = await run(
    `INSERT INTO block_templates (name, kind, section, duration_min, notes, builtin) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (builtin) DO UPDATE SET name = excluded.name, kind = excluded.kind, section = excluded.section, duration_min = excluded.duration_min, notes = excluded.notes
     RETURNING id`,
    [f.name, f.kind, f.section, f.duration_min, f.notes, f.builtin],
  );
  return Response.json({ id: Number(rs.rows[0].id) }, { status: 201 });
});
