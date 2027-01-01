import { getDb, one } from "./db";
import { clozeNumbers, FSRS_FIELDS, newCardValues } from "./cards";
import { topic } from "./outline";
import { HttpError } from "./route";

/** A card's FSRS state carried over from elsewhere (the Anki importer), in FSRS_FIELDS order. */
export type CardSchedule = (string | number | null)[];

export type NewCard = {
  front: string;
  back?: string;
  extra?: string;
  topic_id?: string | null;
  tags?: string;
  /** Where it came from (Anki note guid), so a re-import can skip it. */
  ext_id?: string | null;
  /** Memory state per cloze number (0 for a basic card); missing = new card. */
  schedule?: Record<number, CardSchedule>;
  /** Cloze numbers (0 for basic) to add suspended. */
  suspended?: number[];
};

/**
 * Adds notes to a deck. A note with {{c1::…}} clozes becomes one card per
 * cloze number; anything else is a front/back card. `uploadId`: the file they
 * came from. Returns the card ids.
 */
export async function addCards(deckId: number, notes: NewCard[], uploadId: number | null = null): Promise<number[]> {
  if (!(await one("SELECT id FROM decks WHERE id = ?", [deckId]))) throw new HttpError(404, "Deck not found");
  const fresh = newCardValues();
  const cols = `deck_id, kind, front, back, extra, cloze_index, topic_id, tags, ext_id, upload_id, suspended, ${FSRS_FIELDS.join(", ")}`;
  const marks = Array(11 + FSRS_FIELDS.length).fill("?").join(", ");
  const stmts = [];
  for (const n of notes) {
    const front = n.front.trim();
    if (!front) continue;
    const topicId = topic(n.topic_id ?? null)?.id ?? null;
    const tags = (n.tags ?? "").trim();
    const nums = clozeNumbers(front);
    const rows: [string, number][] = nums.length ? nums.map((c) => ["cloze", c]) : [["basic", 0]];
    for (const [kind, idx] of rows) {
      const fsrs = n.schedule?.[idx] ?? fresh;
      stmts.push({
        sql: `INSERT INTO cards (${cols}) VALUES (${marks}) RETURNING id`,
        args: [deckId, kind, front, (n.back ?? "").trim(), (n.extra ?? "").trim(), idx, topicId, tags, n.ext_id ?? null, uploadId, n.suspended?.includes(idx) ? 1 : 0, ...fsrs],
      });
    }
  }
  if (!stmts.length) return [];
  const db = await getDb();
  const results = await db.batch(stmts, "write");
  return results.map((r) => Number(r.rows[0].id));
}
