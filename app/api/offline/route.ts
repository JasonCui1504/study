import { all, one } from "../../../lib/db";
import type { CardRow } from "../../../lib/cards";
import { cardCounts, today } from "../../../lib/queries";
import { HttpError, id, int, route } from "../../../lib/route";
import { getSettings } from "../../../lib/settings";

// What a device needs to study without a connection (lib/offline.ts).
//   GET            – every deck with its card count, and today's limits
//   GET ?deck=&after= – one deck's cards, a page at a time by card id

const PAGE = 400;

export const GET = route(async (request) => {
  const q = request.nextUrl.searchParams;
  if (q.has("deck")) {
    const deckId = id(q.get("deck"));
    const deck = await one<{ id: number; name: string; section: string; own: number; suspended: number }>("SELECT id, name, section, own, suspended FROM decks WHERE id = ?", [deckId]);
    if (!deck) throw new HttpError(404, "Deck not found");
    const cards = await all<CardRow>("SELECT * FROM cards WHERE deck_id = ? AND suspended = 0 AND id > ? ORDER BY id LIMIT ?", [deckId, int(q.get("after"), 0)!, PAGE]);
    return Response.json({ deck, cards, more: cards.length === PAGE }, { headers: { "Cache-Control": "no-store" } });
  }
  const settings = await getSettings();
  const date = today(settings);
  const [decks, counts, old] = await Promise.all([
    all<{ id: number; name: string; section: string; suspended: number; total: number }>(
      "SELECT d.id, d.name, d.section, d.suspended, COUNT(c.id) AS total FROM decks d LEFT JOIN cards c ON c.deck_id = d.id AND c.suspended = 0 GROUP BY d.id ORDER BY d.name"
    ),
    cardCounts(settings),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM reviews WHERE prev_state != 0 AND local_date = ?", [date]),
  ]);
  const reviewedOld = Number(old?.n ?? 0);
  return Response.json(
    {
      decks,
      limits: { new_per_day: settings.new_per_day, max_reviews: settings.max_reviews, retention: settings.retention },
      day: { date, fresh: counts.reviewedToday - reviewedOld, old: reviewedOld },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
});
