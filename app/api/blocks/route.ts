import { all, run } from "../../../lib/db";
import { blockFields } from "../../../lib/block-fields";
import { body, route } from "../../../lib/route";

export const GET = route(async () => ({ blocks: await all("SELECT * FROM block_templates ORDER BY name") }));

export const POST = route(async (request) => {
  const f = blockFields(await body(request));
  const rs = await run("INSERT INTO block_templates (name, kind, section, duration_min, notes) VALUES (?, ?, ?, ?, ?) RETURNING id", [
    f.name,
    f.kind,
    f.section,
    f.duration_min,
    f.notes,
  ]);
  return Response.json({ id: Number(rs.rows[0].id) }, { status: 201 });
});
