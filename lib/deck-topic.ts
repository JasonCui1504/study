import { OUTLINE } from "./outline";

// Which content category ("6A", "1D") a deck is about, for sorting decks by
// topic. Client-safe.

/** decks.topic_id: "" works it out, this says the deck covers several. */
export const MIXED = "mixed";

export const category = (id: string) => OUTLINE.find((c) => c.id === id) ?? null;
const CODES = OUTLINE.filter((c) => /^\d/.test(c.id)).map((c) => c.id);

/** Chosen by you, else named in the deck's title, else what most of its cards are tagged with. "" = mixed. */
export function deckTopic(deck: { name: string; topic_id: string; total: number }, cards: { topic: string; n: number }[]): string {
  if (deck.topic_id === MIXED) return "";
  if (category(deck.topic_id)) return deck.topic_id;
  const named = CODES.filter((id) => new RegExp(`(^|[^a-z0-9])${id}($|[^a-z0-9])`, "i").test(deck.name));
  if (named.length) return named.length === 1 ? named[0] : "";
  const per = new Map<string, number>();
  for (const c of cards) per.set(c.topic.split(".")[0], (per.get(c.topic.split(".")[0]) ?? 0) + c.n);
  const top = [...per].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] * 2 > deck.total && category(top[0]) ? top[0] : "";
}
