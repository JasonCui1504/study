import { run } from "../../../../lib/db";
import { blockFields } from "../../../../lib/block-fields";
import { body, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const f = blockFields(await body(request));
  await run("UPDATE block_templates SET name = ?, kind = ?, section = ?, duration_min = ?, notes = ? WHERE id = ?", [
    f.name,
    f.kind,
    f.section,
    f.duration_min,
    f.notes,
    id(p.id),
  ]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await run("DELETE FROM block_templates WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
