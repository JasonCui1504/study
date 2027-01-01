import { run } from "../../../../lib/db";
import { bad, body, id, route } from "../../../../lib/route";

/** Suspends or resumes decks: { ids, suspended }. Their cards, and cards suspended one by one, aren't touched. */
export const POST = route(async (request) => {
  const b = await body(request);
  const ids = Array.isArray(b.ids) ? b.ids.map(id) : [];
  if (!ids.length || ids.length > 500) throw bad("Pick at least one deck");
  await run(`UPDATE decks SET suspended = ? WHERE id IN (${ids.map(() => "?").join(", ")})`, [b.suspended ? 1 : 0, ...ids]);
  return { ok: true };
});
