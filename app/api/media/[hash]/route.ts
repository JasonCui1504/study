import { getDb } from "../../../../lib/db";
import { MEDIA_HASH, MEDIA_MAX, MEDIA_TYPES } from "../../../../lib/media";
import { bad, HttpError, route } from "../../../../lib/route";

export const GET = route<{ hash: string }>(async (_request, p) => {
  if (!MEDIA_HASH.test(p.hash)) throw new HttpError(404, "Not found");
  const db = await getDb();
  const row = (await db.execute({ sql: "SELECT type, data FROM media WHERE hash = ?", args: [p.hash] })).rows[0];
  if (!row) throw new HttpError(404, "Not found");
  return new Response(row.data as ArrayBuffer, {
    headers: {
      "Content-Type": String(row.type),
      // The address is a hash of the content, so it never changes.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // An SVG opened on its own must not be able to run scripts on this site.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    },
  });
});

/** Stores one image; the body is the file itself. */
export const PUT = route<{ hash: string }>(async (request, p) => {
  if (!MEDIA_HASH.test(p.hash)) throw bad("Bad image id");
  const type = request.headers.get("content-type") ?? "";
  if (!MEDIA_TYPES.includes(type)) throw bad("That isn't a supported image type");
  const data = await request.arrayBuffer();
  if (!data.byteLength) throw bad("Empty image");
  if (data.byteLength > MEDIA_MAX) throw new HttpError(413, "That image is too large");
  const db = await getDb();
  await db.execute({ sql: "INSERT OR IGNORE INTO media (hash, type, data) VALUES (?, ?, ?)", args: [p.hash, type, data] });
  return { ok: true };
});
