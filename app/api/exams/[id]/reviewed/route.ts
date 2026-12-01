import { run } from "../../../../../lib/db";
import { id, route } from "../../../../../lib/route";

/** Marks a logged exam as fully reviewed (from the mistake log's exam view). */
export const POST = route<{ id: string }>(async (_request, p) => {
  await run("UPDATE exams SET reviewed = 1 WHERE id = ?", [id(p.id)]);
  return { ok: true };
});
