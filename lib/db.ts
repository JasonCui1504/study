import { createClient, type Client } from "@libsql/client";
import { mkdirSync } from "fs";
import { dirname, resolve } from "path";
import { seedBooks } from "./book-seed";
import { seedStarterDeck } from "./starter-deck";
import { seedAamc } from "./aamc";

// Local dev uses a SQLite file (gitignored). Production points
// STUDY_DATABASE_URL at a Turso/libSQL database, since Vercel's filesystem
// doesn't persist.
const DEFAULT_URL = "file:.data/study.db";

const SCHEMA = [
  // Logins: scrypt "salt:hash" per username (see lib/auth.ts).
  `CREATE TABLE IF NOT EXISTS study_users (
    username TEXT PRIMARY KEY,
    hash TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // One JSON value per key (see lib/settings.ts).
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS decks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    section TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // A card plus its FSRS memory state. Cloze notes become one row per cloze number.
  `CREATE TABLE IF NOT EXISTS cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'basic',
    front TEXT NOT NULL,
    back TEXT NOT NULL DEFAULT '',
    extra TEXT NOT NULL DEFAULT '',
    cloze_index INTEGER NOT NULL DEFAULT 0,
    topic_id TEXT,
    tags TEXT NOT NULL DEFAULT '',
    suspended INTEGER NOT NULL DEFAULT 0,
    flagged INTEGER NOT NULL DEFAULT 0,
    due TEXT NOT NULL,
    stability REAL NOT NULL DEFAULT 0,
    difficulty REAL NOT NULL DEFAULT 0,
    elapsed_days INTEGER NOT NULL DEFAULT 0,
    scheduled_days INTEGER NOT NULL DEFAULT 0,
    learning_steps INTEGER NOT NULL DEFAULT 0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    state INTEGER NOT NULL DEFAULT 0,
    last_review TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS cards_due ON cards (due)`,
  `CREATE INDEX IF NOT EXISTS cards_deck ON cards (deck_id)`,
  // Images on imported cards, stored once by content hash (lib/media.ts).
  `CREATE TABLE IF NOT EXISTS media (
    hash TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Every grade given; prev holds the card's state before it, for undo.
  // Files cards were imported from, by name (cards.upload_id).
  `CREATE TABLE IF NOT EXISTS uploads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Pages of a backup being restored, until they're swapped in (app/api/restore).
  `CREATE TABLE IF NOT EXISTS restore_pages (
    tbl TEXT NOT NULL,
    n INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (tbl, n)
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    prev_state INTEGER NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    reviewed_at TEXT NOT NULL,
    local_date TEXT NOT NULL,
    prev TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS reviews_date ON reviews (local_date)`,
  // Confidence (0 = not rated, 1–5) per AAMC outline topic (ids from lib/outline.ts).
  `CREATE TABLE IF NOT EXISTS topic_ratings (
    topic_id TEXT PRIMARY KEY,
    confidence INTEGER NOT NULL DEFAULT 0,
    content_done INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // The study plan. start_min is minutes after local midnight (null = any time that day).
  `CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    start_min INTEGER,
    duration_min INTEGER NOT NULL DEFAULT 60,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'custom',
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT,
    notes TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    auto INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS tasks_date ON tasks (date)`,
  `CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'full_length',
    cp INTEGER,
    cars INTEGER,
    bb INTEGER,
    ps INTEGER,
    reviewed INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS mistakes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT,
    reason TEXT NOT NULL DEFAULT 'content',
    question TEXT NOT NULL DEFAULT '',
    takeaway TEXT NOT NULL DEFAULT '',
    card_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Study time. An open session has ended_at NULL; at most one is open at a time.
  // local_date is the day it started, in the study time zone (drives the heatmap).
  `CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    local_date TEXT NOT NULL,
    minutes INTEGER NOT NULL DEFAULT 0,
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT,
    task_id INTEGER,
    notes TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_date ON sessions (local_date)`,
  // Review books (e.g. the Princeton Review series) → chapters → sections, each
  // with a status: not_started, learning or mastered (see lib/books.ts).
  `CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    section TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    number TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'not_started',
    notes TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS chapters_book ON chapters (book_id)`,
  `CREATE TABLE IF NOT EXISTS book_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
    number TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'not_started',
    sort INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS book_sections_chapter ON book_sections (chapter_id)`,
  // Practice question sets done elsewhere (UWorld, AAMC packs, …): how many, how many right.
  `CREATE TABLE IF NOT EXISTS practice_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT,
    total INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    minutes INTEGER,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS practice_sets_date ON practice_sets (date)`,
  // The question bank: questions imported from online or typed in, answered in the app.
  // choices is a JSON array of strings; answer is the index of the right one.
  `CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL DEFAULT '',
    topic_id TEXT,
    passage TEXT NOT NULL DEFAULT '',
    stem TEXT NOT NULL,
    choices TEXT NOT NULL DEFAULT '[]',
    answer INTEGER,
    explanation TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS question_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    chosen INTEGER,
    correct INTEGER NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0,
    local_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS question_attempts_q ON question_attempts (question_id)`,
  // CARS, one row per passage: timing and accuracy.
  `CREATE TABLE IF NOT EXISTS cars_passages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    discipline TEXT NOT NULL DEFAULT 'humanities',
    questions INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Official AAMC materials: a checklist so none get used up by accident (seeded in lib/aamc.ts).
  `CREATE TABLE IF NOT EXISTS aamc_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'other',
    section TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    done INTEGER NOT NULL DEFAULT 0,
    done_date TEXT,
    exam_id INTEGER,
    notes TEXT NOT NULL DEFAULT ''
  )`,
  // Daily check-in (one per local day): sleep hours, energy/stress 1–5, a win and a fix for tomorrow.
  `CREATE TABLE IF NOT EXISTS checkins (
    date TEXT PRIMARY KEY,
    sleep REAL,
    energy INTEGER,
    stress INTEGER,
    win TEXT NOT NULL DEFAULT '',
    fix TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Schedule blocks you made yourself, and your edits to the built-in ones (lib/blocks.ts).
  `CREATE TABLE IF NOT EXISTS block_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'custom',
    section TEXT NOT NULL DEFAULT '',
    duration_min INTEGER NOT NULL DEFAULT 60,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Phone/browser push: one row per device that turned notifications on (lib/push.ts).
  `CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    device TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // Notifications already sent, so a reminder goes out once however often the pinger runs.
  `CREATE TABLE IF NOT EXISTS push_sent (
    key TEXT PRIMARY KEY,
    sent_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // The server's push signing keys, made on first use (kept out of settings so "Start fresh" can't break devices).
  `CREATE TABLE IF NOT EXISTS push_keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    public_key TEXT NOT NULL,
    private_key TEXT NOT NULL
  )`,
];

// Columns added after the first release. SQLite has no ADD COLUMN IF NOT EXISTS,
// so each runs once and "duplicate column" errors are ignored.
const MIGRATIONS = [
  "ALTER TABLE mistakes ADD COLUMN exam_id INTEGER",
  "ALTER TABLE mistakes ADD COLUMN question_id INTEGER",
  // Mistake re-quiz (lib/requiz.ts): next date it comes back, and how many times in a row it was answered right.
  "ALTER TABLE mistakes ADD COLUMN quiz_due TEXT",
  "ALTER TABLE mistakes ADD COLUMN quiz_step INTEGER NOT NULL DEFAULT 0",
  // Anki import: the source note's id ("guid" or "guid:template"), so importing the same deck again skips what's already here.
  "ALTER TABLE cards ADD COLUMN ext_id TEXT",
  "CREATE INDEX IF NOT EXISTS cards_ext ON cards (ext_id)",
  // Your edits to a built-in schedule block: the built-in's key ("b:…"), one row per edited block.
  "ALTER TABLE block_templates ADD COLUMN builtin TEXT",
  // Screenshots of a missed question: hashes in the media table, separated by spaces.
  "ALTER TABLE mistakes ADD COLUMN images TEXT NOT NULL DEFAULT ''",
  // Decks for cards you write yourself (lib/own-cards.ts).
  "ALTER TABLE decks ADD COLUMN own INTEGER NOT NULL DEFAULT 0",
  "UPDATE decks SET own = 1 WHERE own = 0 AND name = 'Mistakes'",
  "CREATE INDEX IF NOT EXISTS reviews_card ON reviews (card_id)",
  // A suspended deck isn't studied; its cards keep their own state. topic_id: a content category, "mixed", or "" to work it out (lib/deck-topic.ts).
  "ALTER TABLE decks ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE decks ADD COLUMN topic_id TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN upload_id INTEGER",
  "CREATE INDEX IF NOT EXISTS cards_upload ON cards (upload_id)",
  // Reviews made offline: an id from the device, so syncing twice counts once.
  "ALTER TABLE reviews ADD COLUMN client_id TEXT",
  "CREATE UNIQUE INDEX IF NOT EXISTS reviews_client ON reviews (client_id)",
  "CREATE UNIQUE INDEX IF NOT EXISTS block_templates_builtin ON block_templates (builtin)",
];

async function migrate(client: Client) {
  for (const sql of MIGRATIONS) {
    try {
      await client.execute(sql);
    } catch (err) {
      if (!/duplicate column/i.test(String(err))) throw err;
    }
  }
}

let ready: Promise<Client> | null = null;

async function init(): Promise<Client> {
  const url = process.env.STUDY_DATABASE_URL || DEFAULT_URL;
  if (url.startsWith("file:")) mkdirSync(dirname(resolve(url.slice(5))), { recursive: true });
  const client = createClient({ url, authToken: process.env.STUDY_DATABASE_AUTH_TOKEN });
  await client.execute("PRAGMA foreign_keys = ON");
  await client.batch(SCHEMA, "write");
  await migrate(client);
  await seedStarterDeck(client);
  await seedAamc(client);
  await seedBooks(client);
  return client;
}

export function getDb(): Promise<Client> {
  if (!ready) {
    ready = init().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Rows as plain objects (libSQL rows are array-like and don't JSON-serialize cleanly). */
export async function all<T>(sql: string, args: (string | number | null)[] = []): Promise<T[]> {
  const db = await getDb();
  const rs = await db.execute({ sql, args });
  return rs.rows.map((r) => ({ ...r }) as T);
}

export async function one<T>(sql: string, args: (string | number | null)[] = []): Promise<T | null> {
  return (await all<T>(sql, args))[0] ?? null;
}

export async function run(sql: string, args: (string | number | null)[] = []) {
  const db = await getDb();
  return db.execute({ sql, args });
}
