import { addCards, type CardSchedule, type NewCard } from "../../../../lib/card-store";
import { all, getDb, run } from "../../../../lib/db";
import { bad, body, id, route } from "../../../../lib/route";

// One batch of notes from the Anki importer (parsed in the browser, see
// lib/anki.ts). Notes already imported (same Anki id) are skipped, so the same
// deck can be imported again after adding to it in Anki. The exception: a card
// that is the same except for images it lacks gets them added, so a deck first
// imported without images can be completed without losing its progress.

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

const IMG = /!\[[^\]]*\]\([^)\s]*\)/g;
const imageCount = (s: string) => s.match(IMG)?.length ?? 0;
/** Card text ignoring images, spacing and the emphasis marks around them. */
const bare = (s: string) => s.replace(IMG, "").replace(/[\s*]/g, "");

type Existing = { id: number; ext_id: string; front: string; back: string; extra: string };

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
  const uploadId = b.upload_id == null ? null : id(b.upload_id);
  const keep = b.keep_progress !== false;
  const raw = Array.isArray(b.notes) ? (b.notes as Record<string, unknown>[]) : [];
  if (!raw.length) throw bad("Nothing to import");
  if (raw.length > MAX) throw bad(`Send at most ${MAX} notes at a time`);

  const ids = [...new Set(raw.map((n) => text(n.ext_id, 200)).filter(Boolean))];
  const have = new Set<string>();
  const existing = new Map<string, Existing[]>();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = await all<Existing>(`SELECT id, ext_id, front, back, extra FROM cards WHERE ext_id IN (${chunk.map(() => "?").join(", ")})`, chunk);
    for (const r of rows) {
      have.add(r.ext_id);
      const same = existing.get(r.ext_id);
      if (same) same.push(r);
      else existing.set(r.ext_id, [r]);
    }
  }

  const notes: NewCard[] = [];
  const updates: { sql: string; args: (string | number)[] }[] = [];
  let duplicates = 0;
  let updated = 0;
  for (const n of raw) {
    const ext = text(n.ext_id, 200) || null;
    if (ext && have.has(ext)) {
      const next = { front: text(n.front, 20000).trim(), back: text(n.back, 20000).trim(), extra: text(n.extra, 20000).trim() };
      const images = imageCount(next.front + next.back + next.extra);
      const stale = images
        ? (existing.get(ext) ?? []).filter(
            (c) => images > imageCount(c.front + c.back + c.extra) && bare(c.front) === bare(next.front) && bare(c.back) === bare(next.back) && bare(c.extra) === bare(next.extra)
          )
        : [];
      for (const c of stale) updates.push({ sql: "UPDATE cards SET front = ?, back = ?, extra = ? WHERE id = ?", args: [next.front, next.back, next.extra, c.id] });
      if (stale.length) updated++;
      else duplicates++;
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
  if (updates.length) await (await getDb()).batch(updates, "write");
  // Cards imported before file names were kept get theirs when the file is imported again.
  let named = 0;
  const old = uploadId ? [...existing.keys()] : [];
  for (let i = 0; i < old.length; i += 500) {
    const chunk = old.slice(i, i + 500);
    named += (await run(`UPDATE cards SET upload_id = ? WHERE upload_id IS NULL AND ext_id IN (${chunk.map(() => "?").join(", ")})`, [uploadId, ...chunk])).rowsAffected;
  }
  const cards = notes.length ? await addCards(deckId, notes, uploadId) : [];
  return { imported: notes.filter((n) => n.front.trim()).length, cards: cards.length, duplicates, updated, named };
});
