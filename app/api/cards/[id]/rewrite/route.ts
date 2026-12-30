import { addCards } from "../../../../../lib/card-store";
import type { CardRow } from "../../../../../lib/cards";
import { one, run } from "../../../../../lib/db";
import { mediaHashes, mediaMarkup } from "../../../../../lib/media";
import { ownDeck } from "../../../../../lib/own-cards";
import { bad, body, HttpError, id, route, str } from "../../../../../lib/route";

/** Your own version of a card that won't stick: added to Weak spots (with the original's pictures), and the original suspended. */
export const POST = route<{ id: string }>(async (request, p) => {
  const cardId = id(p.id);
  const card = await one<CardRow>("SELECT * FROM cards WHERE id = ?", [cardId]);
  if (!card) throw new HttpError(404, "Not found");
  const b = await body(request);
  const front = str(b.front).slice(0, 5000);
  if (!front) throw bad("Write the one thing to remember");
  const images = [...new Set(mediaHashes(`${card.front}\n${card.back}\n${card.extra}`))];
  const [newId] = await addCards(await ownDeck("weak"), [
    { front, back: str(b.back).slice(0, 5000), extra: images.map(mediaMarkup).join("\n"), topic_id: card.topic_id, tags: "own-words" },
  ]);
  await run("UPDATE cards SET suspended = 1 WHERE id = ?", [cardId]);
  return Response.json({ card_id: newId }, { status: 201 });
});
