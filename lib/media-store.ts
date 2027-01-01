import { all, getDb } from "./db";
import { mediaHashes } from "./media";

const TEXT = "front || char(10) || back || char(10) || extra";

const QUESTION_TEXT = "passage || char(10) || stem || char(10) || choices || char(10) || explanation";

/** Pictures in a bank question. */
export async function questionMedia(id: number): Promise<string[]> {
  return mediaHashes((await all<{ t: string }>(`SELECT ${QUESTION_TEXT} AS t FROM questions WHERE id = ?`, [id]))[0]?.t ?? "");
}

/** Images still used by a card, a logged mistake or a bank question. */
async function usedMedia(): Promise<Set<string>> {
  const [cards, mistakes, questions] = await Promise.all([
    all<{ t: string }>(`SELECT ${TEXT} AS t FROM cards WHERE front LIKE '%/api/media/%' OR back LIKE '%/api/media/%' OR extra LIKE '%/api/media/%'`),
    all<{ images: string }>("SELECT images FROM mistakes WHERE images != ''"),
    all<{ t: string }>(`SELECT ${QUESTION_TEXT} AS t FROM questions WHERE ${QUESTION_TEXT} LIKE '%/api/media/%'`),
  ]);
  return new Set([...cards.flatMap((c) => mediaHashes(c.t)), ...mistakes.flatMap((m) => m.images.split(" ")), ...questions.flatMap((q) => mediaHashes(q.t))]);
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
      { sql: "DELETE FROM uploads WHERE NOT EXISTS (SELECT 1 FROM cards WHERE upload_id = uploads.id)", args: [] },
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
