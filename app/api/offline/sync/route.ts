import type { Grade } from "ts-fsrs";
import { FSRS_FIELDS, fsrsValues, scheduler, toFsrs, type CardRow } from "../../../../lib/cards";
import { all, getDb } from "../../../../lib/db";
import { bad, body, int, route } from "../../../../lib/route";
import { getSettings } from "../../../../lib/settings";
import { localDate } from "../../../../lib/time";

// Grades given without a connection, sent once the device is back online. Each
// has an id made on the device, so sending one twice counts it once. They're
// replayed in order at the time they were given. If the card has since been
// reviewed elsewhere, the later review keeps the schedule and the offline one
// only joins the history.

const MAX = 200;

export const POST = route(async (request) => {
  const b = await body(request);
  const raw = Array.isArray(b.reviews) ? (b.reviews as Record<string, unknown>[]) : [];
  if (!raw.length || raw.length > MAX) throw bad(`Send 1–${MAX} reviews at a time`);
  const now = Date.now();
  const reviews = raw
    .map((r) => {
      const uid = typeof r.uid === "string" ? r.uid : "";
      const cardId = int(r.card_id);
      const rating = int(r.rating);
      const at = Date.parse(String(r.at));
      if (!/^[\w-]{8,64}$/.test(uid) || !cardId || rating == null || rating < 1 || rating > 4 || Number.isNaN(at)) throw bad("Bad review data");
      // A device clock running ahead mustn't put reviews in the future.
      return { uid, cardId, rating: rating as Grade, at: new Date(Math.min(at, now)), ms: Math.min(600_000, Math.max(0, int(r.duration_ms, 0)!)) };
    })
    .sort((x, y) => x.at.getTime() - y.at.getTime());

  const marks = (n: number) => Array(n).fill("?").join(", ");
  const cardIds = [...new Set(reviews.map((r) => r.cardId))];
  const [settings, sent, rows] = await Promise.all([
    getSettings(),
    all<{ client_id: string }>(`SELECT client_id FROM reviews WHERE client_id IN (${marks(reviews.length)})`, reviews.map((r) => r.uid)),
    all<CardRow>(`SELECT * FROM cards WHERE id IN (${marks(cardIds.length)})`, cardIds),
  ]);
  const seen = new Set(sent.map((r) => r.client_id));
  const cards = new Map(rows.map((c) => [Number(c.id), c]));
  const changed = new Set<number>();
  const stmts: { sql: string; args: (string | number | null)[] }[] = [];
  const fsrs = scheduler(settings.retention);
  for (const r of reviews) {
    const card = cards.get(r.cardId);
    if (!card || seen.has(r.uid)) continue; // deleted since, or already counted
    seen.add(r.uid);
    const prev = Object.fromEntries(FSRS_FIELDS.map((f) => [f, card[f]]));
    stmts.push({
      sql: "INSERT INTO reviews (card_id, rating, prev_state, duration_ms, reviewed_at, local_date, prev, client_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [r.cardId, r.rating, card.state, r.ms, r.at.toISOString(), localDate(r.at, settings.time_zone), JSON.stringify(prev), r.uid],
    });
    if (card.last_review && Date.parse(card.last_review) > r.at.getTime()) continue;
    const next = fsrsValues(fsrs.next(toFsrs(card), r.at, r.rating).card);
    cards.set(r.cardId, { ...card, ...Object.fromEntries(FSRS_FIELDS.map((f, i) => [f, next[i]])) } as CardRow);
    changed.add(r.cardId);
  }
  for (const cardId of changed) {
    const c = cards.get(cardId)!;
    stmts.push({ sql: `UPDATE cards SET ${FSRS_FIELDS.map((f) => `${f} = ?`).join(", ")} WHERE id = ?`, args: [...FSRS_FIELDS.map((f) => c[f]), cardId] });
  }
  // One transaction: if the same reviews arrive twice at once, the unique client_id fails the second whole.
  if (stmts.length) await (await getDb()).batch(stmts, "write");
  return { ok: true };
});
