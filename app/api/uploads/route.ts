import { run } from "../../../lib/db";
import { uploadNamed } from "../../../lib/decks";
import { bad, body, id, route, str } from "../../../lib/route";

/**
 * Registers an imported file by name → { id }; the importers put the id on its
 * cards. With `deck_id`, names the file that deck's earlier Anki cards came from.
 */
export const POST = route(async (request) => {
  const b = await body(request);
  const name = str(b.name).slice(0, 200);
  if (!name) throw bad("A file name is required");
  const deckId = b.deck_id == null ? null : id(b.deck_id);
  const upload = await uploadNamed(name);
  if (deckId) await run("UPDATE cards SET upload_id = ? WHERE deck_id = ? AND upload_id IS NULL AND ext_id IS NOT NULL", [upload, deckId]);
  return { id: upload };
});
