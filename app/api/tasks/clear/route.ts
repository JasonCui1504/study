import { getDb } from "../../../../lib/db";
import { TASK_KINDS } from "../../../../lib/planner";
import { bad, body, DATE, id, int, route, str } from "../../../../lib/route";
import { SECTION_IDS } from "../../../../lib/sections";
import { topic } from "../../../../lib/outline";

// "Clear all" on the Schedule. Study time already logged is in `sessions`, not here.

/** Removes blocks: every one, or those from a date on ({ from }); { keep_done } leaves finished ones. */
export const POST = route(async (request) => {
  const b = await body(request);
  const from = str(b.from);
  if (from && !DATE.test(from)) throw bad("Bad date");
  const db = await getDb();
  const rs = await db.execute({ sql: `DELETE FROM tasks WHERE date >= ?${b.keep_done ? " AND done = 0" : ""}`, args: [from] });
  // With no blocks left there's nothing to adjust to a new time zone.
  await db.execute("DELETE FROM settings WHERE key = 'schedule_zone' AND NOT EXISTS (SELECT 1 FROM tasks)");
  return { removed: rs.rowsAffected };
});

/** Undo: puts cleared blocks back as they were ({ tasks }), with their ids so logged sessions still match. */
export const PUT = route(async (request) => {
  const b = await body(request);
  const list = Array.isArray(b.tasks) ? (b.tasks as Record<string, unknown>[]) : [];
  if (!list.length || list.length > 10_000) throw bad("Nothing to put back");
  const stmts = list.map((t) => {
    const title = str(t.title);
    if (!title || !DATE.test(str(t.date))) throw bad("Bad block");
    const start = int(t.start_min);
    return {
      sql: "INSERT OR IGNORE INTO tasks (id, date, start_min, duration_min, title, kind, section, topic_id, notes, done, auto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      args: [
        id(t.id),
        str(t.date),
        start == null ? null : Math.min(1439, Math.max(0, start)),
        Math.min(1440, Math.max(5, int(t.duration_min, 60)!)),
        title,
        (TASK_KINDS as readonly string[]).includes(str(t.kind)) ? str(t.kind) : "custom",
        SECTION_IDS.includes(str(t.section)) ? str(t.section) : "",
        topic(str(t.topic_id))?.id ?? null,
        typeof t.notes === "string" ? t.notes : "",
        t.done ? 1 : 0,
        t.auto ? 1 : 0,
      ],
    };
  });
  await (await getDb()).batch(stmts, "write");
  return { ok: true };
});
