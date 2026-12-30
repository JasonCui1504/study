import type { InStatement } from "@libsql/client";
import { BACKUP_TABLES, RESTORE_WORD, type BackupTable } from "../../../lib/backup";
import { all, getDb, one, run } from "../../../lib/db";
import { bad, body, HttpError, int, route, str } from "../../../lib/route";

// Restoring a backup (lib/backup-file.ts). PUT uploads a page of one table to
// `restore_pages`; POST then swaps everything in as one transaction, inside the
// database, so the site never holds half a backup. DELETE drops uploaded pages.

/** The swap copies the whole collection. */
export const maxDuration = 60;

const known = (t: string): t is BackupTable => (BACKUP_TABLES as readonly string[]).includes(t);

/** Rows whose parent isn't in the backup would break the whole restore, so they're skipped. */
const PARENT: Partial<Record<BackupTable, [column: string, table: BackupTable]>> = {
  cards: ["deck_id", "decks"],
  reviews: ["card_id", "cards"],
  question_attempts: ["question_id", "questions"],
  chapters: ["book_id", "books"],
  book_sections: ["chapter_id", "chapters"],
};

/** How many rows the site has now, shown next to the backup's. */
export const GET = route(async () => {
  const row = await one<Record<string, number>>(`SELECT ${BACKUP_TABLES.map((t) => `(SELECT COUNT(*) FROM ${t}) AS ${t}`).join(", ")}`);
  return Response.json({ counts: row }, { headers: { "Cache-Control": "no-store" } });
});

export const PUT = route(async (request) => {
  const b = await body(request);
  const table = str(b.table);
  const n = int(b.n);
  if (!known(table) || n == null || n < 0) throw bad("Unknown table");
  if (!Array.isArray(b.rows) || !b.rows.length || !b.rows.every((r) => r && typeof r === "object" && !Array.isArray(r))) throw bad("That backup is damaged");
  await run("INSERT OR REPLACE INTO restore_pages (tbl, n, data) VALUES (?, ?, ?)", [table, n, JSON.stringify(b.rows)]);
  return { ok: true };
});

export const DELETE = route(async () => {
  await run("DELETE FROM restore_pages");
  return { ok: true };
});

export const POST = route(async (request) => {
  const b = await body(request);
  if (str(b.confirm).toLowerCase() !== RESTORE_WORD) throw bad(`Type “${RESTORE_WORD}” to confirm`);
  const counts = (b.counts && typeof b.counts === "object" ? b.counts : {}) as Record<string, unknown>;
  const tables = BACKUP_TABLES.filter((t) => t in counts);
  if (!tables.length) throw bad("That backup is empty");
  const staged = new Map((await all<{ tbl: string; n: number }>("SELECT tbl, SUM(json_array_length(data)) AS n FROM restore_pages GROUP BY tbl")).map((r) => [r.tbl, Number(r.n)]));
  if (tables.some((t) => (staged.get(t) ?? 0) !== int(counts[t]))) throw new HttpError(409, "Part of the backup didn't arrive. Nothing was changed; try again.");

  const swap: InStatement[] = [...tables].reverse().map((t) => `DELETE FROM ${t}`);
  for (const t of tables) {
    if (!staged.get(t)) continue;
    // Only columns this version has; ones the backup is too old to have get their defaults.
    const [mine, theirs] = await Promise.all([
      all<{ name: string }>(`PRAGMA table_info(${t})`),
      all<{ key: string }>("SELECT DISTINCT k.key FROM restore_pages p, json_each(p.data, '$[0]') k WHERE p.tbl = ?", [t]),
    ]);
    const has = new Set(theirs.map((k) => k.key));
    const cols = mine.map((c) => c.name).filter((c) => has.has(c));
    if (!cols.length) throw bad("That backup is damaged");
    const parent = PARENT[t];
    swap.push({
      sql: `INSERT INTO ${t} (${cols.map((c) => `"${c}"`).join(", ")})
        SELECT ${cols.map((c) => `json_extract(j.value, '$."${c}"')`).join(", ")} FROM restore_pages p, json_each(p.data) j
        WHERE p.tbl = ?${parent ? ` AND json_extract(j.value, '$.${parent[0]}') IN (SELECT id FROM ${parent[1]})` : ""} ORDER BY p.n, j.key`,
      args: [t],
    });
  }
  // A timer that was running when the backup was made would have been "running" ever since.
  if (tables.includes("sessions")) swap.push("DELETE FROM sessions WHERE ended_at IS NULL");
  // The starter content must not be added on top.
  for (const key of ["_seeded", "_aamc_seeded", "_books_seeded"]) swap.push({ sql: "INSERT OR IGNORE INTO settings (key, value) VALUES (?, 'true')", args: [key] });
  swap.push("DELETE FROM restore_pages");
  const db = await getDb();
  try {
    await db.batch(swap, "write");
  } catch (err) {
    console.error(err);
    throw new HttpError(500, "The backup couldn't be put in place, so nothing was changed.");
  }
  return { ok: true };
});
