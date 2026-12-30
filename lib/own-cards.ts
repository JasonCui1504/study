import { one, run } from "./db";

// Decks for cards you write yourself, next to the pre-made ones. Their new cards
// are studied before pre-made new cards (decks.own).

export const OWN_DECKS = {
  missed: { name: "Mistakes", description: "Cards made from questions you missed." },
  weak: { name: "Weak spots", description: "Concepts that don't stick, in your own words." },
} as const;

/** The id of one of your own decks, made on first use. */
export async function ownDeck(kind: keyof typeof OWN_DECKS): Promise<number> {
  const { name, description } = OWN_DECKS[kind];
  const have = await one<{ id: number; own: number }>("SELECT id, own FROM decks WHERE name = ? ORDER BY own DESC, id LIMIT 1", [name]);
  if (have) {
    if (!have.own) await run("UPDATE decks SET own = 1 WHERE id = ?", [have.id]);
    return Number(have.id);
  }
  const rs = await run("INSERT INTO decks (name, description, own) VALUES (?, ?, 1) RETURNING id", [name, description]);
  return Number(rs.rows[0].id);
}

/** Times a card has been failed: lapses, or every Again given here, whichever is more. */
export const MISSES = "MAX(c.lapses, (SELECT COUNT(*) FROM reviews r WHERE r.card_id = c.id AND r.rating = 1))";
