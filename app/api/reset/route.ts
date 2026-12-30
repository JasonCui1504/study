import { getDb } from "../../../lib/db";
import { dropAllUnused } from "../../../lib/media-store";
import { RESET_PARTS, RESET_WORD } from "../../../lib/reset";
import { bad, body, route, str } from "../../../lib/route";

/** Clears the chosen areas ({ parts: [...], confirm: "clear" }). Irreversible. */
export const POST = route(async (request) => {
  const b = await body(request);
  if (str(b.confirm).toLowerCase() !== RESET_WORD) throw bad(`Type “${RESET_WORD}” to confirm`);
  const want = new Set(Array.isArray(b.parts) ? b.parts.map(String) : []);
  const parts = RESET_PARTS.filter((p) => want.has(p.id));
  if (!parts.length) throw bad("Pick at least one thing to clear");
  const db = await getDb();
  await db.batch(
    parts.flatMap((p) => p.sql.map((sql) => ({ sql, args: [] }))),
    "write"
  );
  if (["cards", "mistakes", "practice"].some((p) => want.has(p))) await dropAllUnused();
  return { cleared: parts.map((p) => p.id) };
});
