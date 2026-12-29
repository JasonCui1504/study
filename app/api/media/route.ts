import { all } from "../../../lib/db";
import { MEDIA_HASH } from "../../../lib/media";
import { bad, body, route } from "../../../lib/route";

/** Which of these images still need uploading: POST { hashes } → { missing }. */
export const POST = route(async (request) => {
  const b = await body(request);
  const hashes = Array.isArray(b.hashes) ? [...new Set(b.hashes.map(String))] : [];
  if (!hashes.length || hashes.length > 500 || !hashes.every((h) => MEDIA_HASH.test(h))) throw bad("Bad image list");
  const rows = await all<{ hash: string }>(`SELECT hash FROM media WHERE hash IN (${hashes.map(() => "?").join(", ")})`, hashes);
  const have = new Set(rows.map((r) => r.hash));
  return { missing: hashes.filter((h) => !have.has(h)) };
});
