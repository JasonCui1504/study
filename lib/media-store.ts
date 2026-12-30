import { all, getDb } from "./db";
import { mediaHashes } from "./media";

const TEXT = "front || char(10) || back || char(10) || extra";

/** Images still used by a card or a logged mistake. */
async function usedMedia(): Promise<Set<string>> {
  const [cards, mistakes] = await Promise.all([
    all<{ t: string }>(`SELECT ${TEXT} AS t FROM cards WHERE front LIKE '%/api/media/%' OR back LIKE '%/api/media/%' OR extra LIKE '%/api/media/%'`),
    all<{ images: string }>("SELECT images FROM mistakes WHERE images != ''"),
  ]);
  return new Set([...cards.flatMap((c) => mediaHashes(c.t)), ...mistakes.flatMap((m) => m.images.split(" "))]);
}

/** Deletes those of the given images that nothing uses any more. */
export async function dropUnused(hashes: string[]) {
  if (!hashes.length) return;
  const used = await usedMedia();
  const gone = [...new Set(hashes)].filter((h) => !used.has(h));
  const db = await getDb();
  for (let i = 0; i < gone.length; i += 500) {
    const chunk = gone.slice(i, i + 500);
    await db.execute({ sql: `DELETE FROM media WHERE hash IN (${chunk.map(() => "?").join(", ")})`, args: chunk });
  }
}

/** Every stored image nothing uses (after "Start fresh"). */
export async function dropAllUnused() {
  await dropUnused((await all<{ hash: string }>("SELECT hash FROM media")).map((r) => r.hash));
}

/** Deletes a deck with its cards, and the images nothing else uses. */
export async function deleteDeck(deckId: number) {
  const cards = await all<{ t: string }>(`SELECT ${TEXT} AS t FROM cards WHERE deck_id = ?`, [deckId]);
  const db = await getDb();
  await db.batch(
    [
      { sql: "UPDATE mistakes SET card_id = NULL WHERE card_id IN (SELECT id FROM cards WHERE deck_id = ?)", args: [deckId] },
      { sql: "DELETE FROM cards WHERE deck_id = ?", args: [deckId] },
      { sql: "DELETE FROM decks WHERE id = ?", args: [deckId] },
    ],
    "write"
  );
  await dropUnused(cards.flatMap((c) => mediaHashes(c.t)));
}

/** Deletes one card, and its images if nothing else uses them. */
export async function deleteCard(cardId: number) {
  const card = (await all<{ t: string }>(`SELECT ${TEXT} AS t FROM cards WHERE id = ?`, [cardId]))[0];
  if (!card) return;
  const db = await getDb();
  await db.batch(
    [
      { sql: "UPDATE mistakes SET card_id = NULL WHERE card_id = ?", args: [cardId] },
      { sql: "DELETE FROM cards WHERE id = ?", args: [cardId] },
    ],
    "write"
  );
  await dropUnused(mediaHashes(card.t));
}
