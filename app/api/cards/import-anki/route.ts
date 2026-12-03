import { addCards, type CardSchedule, type NewCard } from "../../../../lib/card-store";
import { all } from "../../../../lib/db";
import { bad, body, id, route } from "../../../../lib/route";

// One batch of notes from the Anki importer (parsed in the browser, see
// lib/anki.ts). Notes already imported (same Anki id) are skipped, so the same
// deck can be imported again after adding to it in Anki.

const MAX = 1000;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown, lo: number, hi: number) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw bad("Bad scheduling data");
  return Math.min(hi, Math.max(lo, n));
};
const iso = (v: unknown) => {
  if (v == null) return null;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw bad("Bad scheduling date");
  return d.toISOString();
};

function sched(v: unknown): CardSchedule {
  const s = (v ?? {}) as Record<string, unknown>;
  const due = iso(s.due);
  if (!due) throw bad("Bad scheduling date");
  // FSRS_FIELDS order: due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review
  return [
    due,
    num(s.stability, 0.01, 36500),
    num(s.difficulty, 1, 10),
    Math.round(num(s.elapsed_days, 0, 36500)),
    Math.round(num(s.scheduled_days, 0, 36500)),
    0,
    Math.round(num(s.reps, 0, 100000)),
    Math.round(num(s.lapses, 0, 100000)),
    Math.round(num(s.state, 1, 3)),
    iso(s.last_review),
  ];
}

export const POST = route(async (request) => {
  const b = await body(request);
  const deckId = id(b.deck_id);
  const keep = b.keep_progress !== false;
  const raw = Array.isArray(b.notes) ? (b.notes as Record<string, unknown>[]) : [];
  if (!raw.length) throw bad("Nothing to import");
  if (raw.length > MAX) throw bad(`Send at most ${MAX} notes at a time`);

  const ids = [...new Set(raw.map((n) => text(n.ext_id, 200)).filter(Boolean))];
  const have = new Set<string>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = await all<{ ext_id: string }>(`SELECT DISTINCT ext_id FROM cards WHERE ext_id IN (${chunk.map(() => "?").join(", ")})`, chunk);
    for (const r of rows) have.add(r.ext_id);
  }

  const notes: NewCard[] = [];
  let duplicates = 0;
  for (const n of raw) {
    const ext = text(n.ext_id, 200) || null;
    if (ext && have.has(ext)) {
      duplicates++;
      continue;
    }
    if (ext) have.add(ext);
    const schedule: Record<number, CardSchedule> = {};
    if (keep && n.schedule && typeof n.schedule === "object") {
      for (const [k, v] of Object.entries(n.schedule as Record<string, unknown>)) schedule[Math.round(num(k, 0, 500))] = sched(v);
    }
    notes.push({
      front: text(n.front, 20000),
      back: text(n.back, 20000),
      extra: text(n.extra, 20000),
      tags: text(n.tags, 500),
      ext_id: ext,
      schedule,
      suspended: Array.isArray(n.suspended) ? n.suspended.map((x) => Math.round(num(x, 0, 500))) : [],
    });
  }
  const cards = notes.length ? await addCards(deckId, notes) : [];
  return { imported: notes.filter((n) => n.front.trim()).length, cards: cards.length, duplicates };
});
