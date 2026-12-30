import { all, getDb, one } from "./db";

// Settings → Storage: how much of the database is used and by what, next to the
// limits of the free plans this site runs on. Checked December 2026 against
// turso.tech/pricing and vercel.com/docs/plans/hobby.

export const GB = 1e9;
export const TURSO_FREE = { storage: 5 * GB, reads: 500e6, writes: 10e6 };
export const VERCEL_HOBBY = [
  { label: "Data sent to your devices", limit: "100 GB a month" },
  { label: "Requests to the site's functions", limit: "1 million a month" },
  { label: "Processing time", limit: "4 hours a month" },
];

// Fixed list, so table names never come from outside.
const GROUPS = [
  { id: "images", label: "Card images", tables: ["media"] },
  { id: "cards", label: "Flashcards", tables: ["cards", "decks"] },
  { id: "reviews", label: "Review history", tables: ["reviews"] },
  { id: "practice", label: "Practice, exams and mistakes", tables: ["questions", "question_attempts", "practice_sets", "cars_passages", "exams", "aamc_materials", "mistakes"] },
  { id: "plan", label: "Schedule and study time", tables: ["tasks", "block_templates", "sessions", "checkins"] },
  { id: "books", label: "Books, topics and settings", tables: ["books", "chapters", "book_sections", "topic_ratings", "settings"] },
] as const;

export type StorageGroup = { id: string; label: string; rows: number; bytes: number };
export type AccountUsage = { storage: number; reads: number; writes: number };

/** Rows in a table and the bytes of their contents (indexes and overhead not included). */
async function measure(table: string): Promise<{ rows: number; bytes: number }> {
  const cols = await all<{ name: string }>(`PRAGMA table_info(${table})`);
  // length() of a blob comes from the row header, so image data isn't read.
  const size = cols.map(({ name }) => `COALESCE(length(CASE typeof("${name}") WHEN 'text' THEN CAST("${name}" AS BLOB) ELSE "${name}" END), 0)`).join(" + ");
  const r = await one<{ n: number; b: number | null }>(`SELECT COUNT(*) AS n, SUM(${size || "0"}) AS b FROM ${table}`);
  return { rows: Number(r?.n ?? 0), bytes: Number(r?.b ?? 0) };
}

/** The database file's size, or null where the host doesn't report it. */
async function fileSize(): Promise<number | null> {
  try {
    const db = await getDb();
    const pages = Number((await db.execute("PRAGMA page_count")).rows[0]?.[0]);
    const size = Number((await db.execute("PRAGMA page_size")).rows[0]?.[0]);
    return pages > 0 && size > 0 ? pages * size : null;
  } catch {
    return null;
  }
}

/** This month's usage for the whole Turso account; needs TURSO_API_TOKEN and TURSO_ORG. */
async function accountUsage(): Promise<{ usage: AccountUsage | null; state: "off" | "ok" | "error" }> {
  const token = process.env.TURSO_API_TOKEN;
  const org = process.env.TURSO_ORG;
  if (!token || !org) return { usage: null, state: "off" };
  try {
    const res = await fetch(`https://api.turso.tech/v1/organizations/${encodeURIComponent(org)}/usage`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`Turso answered ${res.status}`);
    const u = ((await res.json()) as { organization?: { usage?: Record<string, unknown> } }).organization?.usage;
    const usage = { storage: Number(u?.storage_bytes), reads: Number(u?.rows_read), writes: Number(u?.rows_written) };
    if (!Object.values(usage).every(Number.isFinite)) throw new Error("Unexpected answer from Turso");
    return { usage, state: "ok" };
  } catch (err) {
    console.warn("Turso usage lookup failed", err);
    return { usage: null, state: "error" };
  }
}

export async function storageReport() {
  const [groups, file, account, images] = await Promise.all([
    Promise.all(
      GROUPS.map(async (g): Promise<StorageGroup> => {
        const parts = await Promise.all(g.tables.map(measure));
        return { id: g.id, label: g.label, rows: parts.reduce((a, p) => a + p.rows, 0), bytes: parts.reduce((a, p) => a + p.bytes, 0) };
      })
    ),
    fileSize(),
    accountUsage(),
    one<{ n: number; avg: number | null; max: number | null }>("SELECT COUNT(*) AS n, AVG(length(data)) AS avg, MAX(length(data)) AS max FROM media"),
  ]);
  const content = groups.reduce((a, g) => a + g.bytes, 0);
  return {
    groups,
    /** True when the size is the database file's own; otherwise it's the contents added up, a little low. */
    exact: file != null,
    total: file ?? content,
    account,
    images: { count: Number(images?.n ?? 0), avg: Number(images?.avg ?? 0), max: Number(images?.max ?? 0) },
  };
}

export function formatBytes(n: number): string {
  if (n < 1000) return `${Math.round(n)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do {
    n /= 1000;
    i++;
  } while (n >= 999.5 && i < units.length - 1);
  return `${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)} ${units[i]}`;
}
