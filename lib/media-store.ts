import { all, getDb } from "./db";
import { mediaHashes } from "./media";

type Texts = { front: string; back: string; extra: string };
const WITH_MEDIA = "(front LIKE '%/api/media/%' OR back LIKE '%/api/media/%' OR extra LIKE '%/api/media/%')";
const used = (rows: Texts[]) => new Set(rows.flatMap((r) => mediaHashes(`${r.front}\n${r.back}\n${r.extra}`)));

/** Deletes a deck with its cards, and the images no other deck uses. */
export async function deleteDeck(deckId: number) {
  const cards = await all<Texts>(`SELECT front, back, extra FROM cards WHERE deck_id = ? AND ${WITH_MEDIA}`, [deckId]);
  const db = await getDb();
  await db.batch(
    [
      { sql: "DELETE FROM cards WHERE deck_id = ?", args: [deckId] },
      { sql: "DELETE FROM decks WHERE id = ?", args: [deckId] },
    ],
    "write"
  );
  if (!cards.length) return;
  const kept = used(await all<Texts>(`SELECT front, back, extra FROM cards WHERE ${WITH_MEDIA}`));
  const gone = [...used(cards)].filter((h) => !kept.has(h));
  for (let i = 0; i < gone.length; i += 500) {
    const chunk = gone.slice(i, i + 500);
    await db.execute({ sql: `DELETE FROM media WHERE hash IN (${chunk.map(() => "?").join(", ")})`, args: chunk });
  }
}
