import { all } from "../../../lib/db";
import { BACKUP_PAGE, BACKUP_TABLES, type BackupTable } from "../../../lib/backup";
import { bad, int, route } from "../../../lib/route";

/** One page of one table, for the backup download: GET ?table=cards&offset=0. table=media lists the pictures, without their contents. */
export const GET = route(async (request) => {
  const q = request.nextUrl.searchParams;
  const table = q.get("table") ?? "";
  const media = table === "media";
  if (!media && !(BACKUP_TABLES as readonly string[]).includes(table)) throw bad("Unknown table");
  const offset = Math.max(0, int(q.get("offset"), 0)!);
  // The table name comes from the fixed list above, never from the request as-is.
  const rows = await all<Record<string, unknown>>(`SELECT ${media ? "hash, type" : "*"} FROM ${table as BackupTable | "media"} ORDER BY rowid LIMIT ? OFFSET ?`, [BACKUP_PAGE, offset]);
  return Response.json({ rows, more: rows.length === BACKUP_PAGE }, { headers: { "Cache-Control": "no-store" } });
});
