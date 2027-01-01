import { all, one, run } from "./db";
import { deckTopic } from "./deck-topic";

/** Decks that are studied; cards in the others wait, keeping their progress. For a query on `cards`. */
export const ACTIVE_DECK = "deck_id NOT IN (SELECT id FROM decks WHERE suspended = 1)";

/** Where some of a deck's cards came from; `date`: when the first of them was imported. `unnamed`: imported from Anki before file names were kept. */
export type Source = { upload_id: number | null; label: string; cards: number; date: string | null; unnamed: boolean };

export type DeckSummary = {
  id: number;
  name: string;
  section: string;
  description: string;
  topic_id: string;
  suspended: number;
  created_at: string;
  total: number;
  fresh: number;
  due: number;
  /** Cards suspended one by one. */
  off: number;
  seen: number;
  lapses: number;
  last_review: string | null;
  /** Content category, "" when mixed. */
  topic: string;
  sources: Source[];
};

/** Sources per deck, biggest first. */
export async function deckSources(deckId?: number): Promise<Map<number, Source[]>> {
  const rows = await all<{ deck_id: number; own: number; upload_id: number | null; name: string | null; date: string | null; kind: string; n: number }>(
    `SELECT x.*, u.name, d.own FROM (
       SELECT deck_id, upload_id, CASE WHEN upload_id IS NOT NULL THEN 'upload' WHEN ext_id IS NOT NULL THEN 'anki' WHEN tags = 'starter' THEN 'starter' ELSE 'made' END AS kind, COUNT(*) AS n, MIN(created_at) AS date
       FROM cards ${deckId ? "WHERE deck_id = ?" : ""} GROUP BY deck_id, upload_id, kind
     ) x JOIN decks d ON d.id = x.deck_id LEFT JOIN uploads u ON u.id = x.upload_id ORDER BY x.n DESC`,
    deckId ? [deckId] : []
  );
  const out = new Map<number, Source[]>();
  for (const r of rows) {
    const unnamed = r.kind === "anki" || (r.kind === "upload" && !r.name);
    const label = unnamed ? "Anki file (name not saved)" : r.kind === "upload" ? r.name! : r.kind === "starter" ? "Starter deck" : r.own ? "Written by you" : "Added here";
    out.set(Number(r.deck_id), [...(out.get(Number(r.deck_id)) ?? []), { upload_id: r.upload_id, label, cards: Number(r.n), date: r.kind === "upload" || r.kind === "anki" ? r.date : null, unnamed }]);
  }
  return out;
}

export async function deckSummaries(): Promise<DeckSummary[]> {
  const [decks, topics, sources] = await Promise.all([
    all<Omit<DeckSummary, "topic" | "sources">>(
      `SELECT d.id, d.name, d.section, d.description, d.topic_id, d.suspended, d.created_at, COUNT(c.id) AS total,
         COALESCE(SUM(c.state = 0 AND c.suspended = 0), 0) AS fresh,
         COALESCE(SUM(c.state != 0 AND c.suspended = 0 AND c.due <= ?), 0) AS due,
         COALESCE(SUM(c.suspended), 0) AS off, COALESCE(SUM(c.state != 0), 0) AS seen,
         COALESCE(SUM(c.lapses), 0) AS lapses, MAX(c.last_review) AS last_review
       FROM decks d LEFT JOIN cards c ON c.deck_id = d.id GROUP BY d.id ORDER BY d.name COLLATE NOCASE`,
      [new Date().toISOString()]
    ),
    all<{ deck_id: number; topic: string; n: number }>("SELECT deck_id, topic_id AS topic, COUNT(*) AS n FROM cards WHERE topic_id IS NOT NULL GROUP BY deck_id, topic_id"),
    deckSources(),
  ]);
  return decks.map((d) => ({ ...d, topic: deckTopic(d, topics.filter((t) => t.deck_id === d.id)), sources: sources.get(Number(d.id)) ?? [] }));
}

/** Decks for a study menu: the active ones, and the one already chosen. */
export function studyDecks(chosen = ""): Promise<{ id: number; name: string }[]> {
  return all("SELECT id, name FROM decks WHERE suspended = 0 OR id = ? ORDER BY name", [Number(chosen) || 0]);
}

/** The upload with this name, made on first use (importing a file again is the same upload). */
export async function uploadNamed(name: string): Promise<number> {
  const have = await one<{ id: number }>("SELECT id FROM uploads WHERE name = ? COLLATE NOCASE ORDER BY id LIMIT 1", [name]);
  return Number(have?.id ?? (await run("INSERT INTO uploads (name) VALUES (?) RETURNING id", [name])).rows[0].id);
}
