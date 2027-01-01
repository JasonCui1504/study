import { run } from "../../../../lib/db";
import { category, MIXED } from "../../../../lib/deck-topic";
import { deleteDeck } from "../../../../lib/media-store";
import { bad, body, id, route, str } from "../../../../lib/route";
import { SECTION_IDS } from "../../../../lib/sections";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const b = await body(request);
  const name = str(b.name);
  if (!name) throw bad("A deck name is required");
  const topic = str(b.topic_id);
  await run("UPDATE decks SET name = ?, section = ?, description = ?, topic_id = ? WHERE id = ?", [
    name,
    SECTION_IDS.includes(str(b.section)) ? str(b.section) : "",
    str(b.description),
    topic === MIXED || category(topic) ? topic : "",
    id(p.id),
  ]);
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  await deleteDeck(id(p.id));
  return { ok: true };
});
