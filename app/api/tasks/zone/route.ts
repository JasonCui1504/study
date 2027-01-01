import { all, getDb } from "../../../../lib/db";
import type { Task } from "../../../../lib/queries";
import { bad, body, DATE, id, int, route, str } from "../../../../lib/route";
import { getSettings } from "../../../../lib/settings";
import { localDate } from "../../../../lib/time";
import { MOVES, moves, moveZone, validZone, type Move } from "../../../../lib/zone";

const setZone = (zone: string) => ({
  sql: "INSERT INTO settings (key, value) VALUES ('schedule_zone', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  args: [JSON.stringify(zone)],
});

/**
 * Brings upcoming blocks from the zone they were made in ({ from }) to the
 * current one: { move } "all" or "work" (WORK blocks only) keep their real
 * moment, "none" keeps every clock time. Returns what moved, for Undo.
 */
export const POST = route(async (request) => {
  const b = await body(request);
  const from = str(b.from);
  if (!validZone(from)) throw bad("Pick the time zone your blocks are in");
  if (!(MOVES as readonly string[]).includes(str(b.move))) throw bad("Pick what to move");
  const settings = await getSettings();
  const now = localDate(new Date(), from);
  const tasks = await all<Task>("SELECT * FROM tasks WHERE date >= ? AND start_min IS NOT NULL", [now]);
  const before = [];
  const stmts = [];
  for (const t of tasks) {
    if (!moves(t, now, str(b.move) as Move)) continue;
    const to = moveZone(t.date, Number(t.start_min), from, settings.time_zone);
    if (to.date === t.date && to.start_min === Number(t.start_min)) continue;
    before.push({ id: t.id, date: t.date, start_min: t.start_min });
    stmts.push({ sql: "UPDATE tasks SET date = ?, start_min = ? WHERE id = ?", args: [to.date, to.start_min, t.id] });
  }
  await (await getDb()).batch([...stmts, setZone("")], "write");
  return { before, schedule_zone: settings.schedule_zone };
});

/** Undo: { before, schedule_zone } as returned by POST. */
export const PUT = route(async (request) => {
  const b = await body(request);
  const list = Array.isArray(b.before) ? (b.before as Record<string, unknown>[]) : [];
  const zone = str(b.schedule_zone);
  if (zone && !validZone(zone)) throw bad("Unknown time zone");
  const stmts = list.map((t) => {
    const start = int(t.start_min);
    if (!DATE.test(str(t.date)) || start == null || start < 0 || start > 1439) throw bad("Bad block");
    return { sql: "UPDATE tasks SET date = ?, start_min = ? WHERE id = ?", args: [str(t.date), start, id(t.id)] };
  });
  await (await getDb()).batch([...stmts, setZone(zone)], "write");
  return { ok: true };
});
