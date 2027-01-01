import { all, getDb } from "../../../../lib/db";
import type { Task } from "../../../../lib/queries";
import { bad, body, DATE, int, route, str } from "../../../../lib/route";
import { addDays } from "../../../../lib/time";

/**
 * Week tools on the Schedule:
 *   { action: "repeat", start, weeks }  copies a week's blocks (WORK included) onto the next `weeks` weeks,
 *                                       skipping any that are already there
 *   { action: "clear", start }          removes the week's unfinished blocks
 * `start` is the Sunday that starts the week.
 */
export const POST = route(async (request) => {
  const b = await body(request);
  const start = str(b.start);
  if (!DATE.test(start)) throw bad("A week start date is required");
  const end = addDays(start, 6);
  const db = await getDb();

  if (b.action === "clear") {
    const rs = await db.execute({ sql: "DELETE FROM tasks WHERE date BETWEEN ? AND ? AND done = 0", args: [start, end] });
    return { removed: rs.rowsAffected };
  }
  if (b.action !== "repeat") throw bad("Unknown action");
  const weeks = Math.min(26, Math.max(1, int(b.weeks, 1)!));
  const src = await all<Task>("SELECT * FROM tasks WHERE date BETWEEN ? AND ? AND kind != 'exam'", [start, end]);
  if (!src.length) throw bad("That week is empty: add some blocks first");
  const existing = new Set(
    (await all<{ k: string }>("SELECT date || '|' || COALESCE(start_min, '') || '|' || title AS k FROM tasks WHERE date > ? AND date <= ?", [end, addDays(end, weeks * 7)])).map(
      (r) => r.k
    )
  );
  const stmts = [];
  for (let w = 1; w <= weeks; w++) {
    for (const t of src) {
      const date = addDays(t.date, w * 7);
      if (existing.has(`${date}|${t.start_min ?? ""}|${t.title}`)) continue;
      stmts.push({
        sql: "INSERT INTO tasks (date, start_min, duration_min, title, kind, section, topic_id, notes, done, auto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)",
        args: [date, t.start_min, t.duration_min, t.title, t.kind, t.section, t.topic_id, t.notes],
      });
    }
  }
  if (stmts.length) await db.batch(stmts, "write");
  return { added: stmts.length };
});
