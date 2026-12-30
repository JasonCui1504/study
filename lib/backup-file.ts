import { strFromU8, strToU8, unzipSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { api } from "../app/ui";
import { send } from "./anki-media";
import { BACKUP_FORMAT, BACKUP_TABLES, BACKUP_VERSION, type BackupTable } from "./backup";
import { mediaHashes } from "./media";

// Browser side of Settings → Backup: writes the backup file, reads one back, and
// restores it. A backup is a .zip with data.json (every table) and media/<hash>
// (the pictures). Backups made before pictures were included are plain .json
// files; those can be restored too.

type Row = Record<string, unknown>;
type Tables = Partial<Record<BackupTable, Row[]>>;
type Images = Record<string, string>; // hash → content type
export type Backup = {
  exportedAt: string;
  tables: Tables;
  images: Images;
  /** Every picture the data uses, whether or not it's in the file. */
  used: string[];
  read: (hashes: string[]) => Map<string, Uint8Array>;
};
type Progress = (status: string) => void;

const PARALLEL = 4;
/** Under Vercel's 4.5 MB request limit, with room for multi-byte characters. */
const CHUNK_BYTES = 2_500_000;
const CHUNK_ROWS = 500;

async function inParallel<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    })
  );
}

async function pages<T>(table: string, onRows: (n: number) => void): Promise<T[]> {
  const rows: T[] = [];
  for (let more = true; more; ) {
    onRows(rows.length);
    const page = await api<{ rows: T[]; more: boolean }>(`backup?table=${table}&offset=${rows.length}`);
    rows.push(...page.rows);
    more = page.more;
  }
  return rows;
}

/** Collects everything into one .zip. Pictures that can't be fetched stop it: a backup must be whole. */
export async function makeBackup(withImages: boolean, progress: Progress): Promise<{ file: Blob; rows: number; images: number }> {
  const tables: Tables = {};
  let rows = 0;
  for (const table of BACKUP_TABLES) {
    tables[table] = await pages<Row>(table, () => progress(`Saving ${table.replace(/_/g, " ")}…`));
    rows += tables[table].length;
  }
  const list = withImages ? await pages<{ hash: string; type: string }>("media", () => progress("Listing pictures…")) : [];

  let parts: BlobPart[] = [];
  const zip = new Zip((err, chunk) => {
    if (err) throw err;
    parts.push(chunk as Uint8Array<ArrayBuffer>);
  });
  const add = (entry: ZipDeflate | ZipPassThrough, data: Uint8Array) => {
    zip.add(entry);
    entry.push(data, true);
  };
  const data = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exported_at: new Date().toISOString(), tables, images: Object.fromEntries(list.map((m) => [m.hash, m.type])) };
  add(new ZipDeflate("data.json", { level: 6 }), strToU8(JSON.stringify(data)));
  let done = 0;
  await inParallel(list, async ({ hash }) => {
    const res = await send(`/api/media/${hash}`, {}, "Couldn't download all the pictures. Check your connection and try again.");
    // Already compressed, so stored as they are.
    add(new ZipPassThrough(`media/${hash}`), new Uint8Array(await res.arrayBuffer()));
    if (++done % 100 === 0) parts = [new Blob(parts)]; // lets the browser move it out of memory
    progress(`Saving pictures… ${done} of ${list.length}`);
  });
  zip.end();
  return { file: new Blob(parts, { type: "application/zip" }), rows, images: list.length };
}

export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const NOT_OURS = "That isn't a backup from this site.";

export async function readBackup(file: Blob): Promise<Backup> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  let text = "";
  let data: { format?: unknown; version?: unknown; exported_at?: unknown; tables?: unknown; images?: unknown };
  const inFile = new Set<string>();
  try {
    if (zipped) {
      const found = unzipSync(bytes, {
        filter: (f) => {
          if (f.name.startsWith("media/")) inFile.add(f.name.slice(6));
          return f.name === "data.json";
        },
      });
      text = strFromU8(found["data.json"]);
    } else text = strFromU8(bytes);
    data = JSON.parse(text);
  } catch {
    throw new Error(zipped ? "That file is damaged, or isn't a backup from this site." : NOT_OURS);
  }
  if (data?.format !== BACKUP_FORMAT || !data.tables || typeof data.tables !== "object") throw new Error(NOT_OURS);
  if (Number(data.version) > BACKUP_VERSION) throw new Error("That backup was made by a newer version of this site.");
  const tables: Tables = {};
  for (const t of BACKUP_TABLES) {
    const rows = (data.tables as Record<string, unknown>)[t];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) throw new Error(NOT_OURS);
    tables[t] = rows as Row[];
  }
  if (!Object.values(tables).some((r) => r.length)) throw new Error("That backup is empty.");
  const images = Object.fromEntries(Object.entries((data.images ?? {}) as Images).filter(([h]) => inFile.has(h)));
  const used = new Set(mediaHashes(text));
  for (const m of tables.mistakes ?? []) for (const h of String(m.images ?? "").split(" ")) if (h) used.add(h);
  return {
    exportedAt: String(data.exported_at ?? ""),
    tables,
    images,
    used: [...used],
    read(hashes) {
      const want = new Set(hashes.map((h) => `media/${h}`));
      return new Map(Object.entries(unzipSync(bytes, { filter: (f) => want.has(f.name) })).map(([n, d]) => [n.slice(6), d]));
    },
  };
}

/** Which of these pictures the site doesn't have. */
export async function missingImages(hashes: string[]): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < hashes.length; i += 500) out.push(...(await api<{ missing: string[] }>("media", "POST", { hashes: hashes.slice(i, i + 500) })).missing);
  return out;
}

const post = (path: string, method: string, body: unknown) =>
  send(`/api/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, "Couldn't reach the site. Nothing was changed; try again.");

/** Splits rows into requests small enough to send. */
export function chunks(rows: Row[]): Row[][] {
  const out: Row[][] = [];
  let size = Infinity;
  for (const row of rows) {
    const n = strToU8(JSON.stringify(row)).length;
    if (size + n > CHUNK_BYTES || out[out.length - 1].length >= CHUNK_ROWS) {
      out.push([]);
      size = 0;
    }
    out[out.length - 1].push(row);
    size += n;
  }
  return out;
}

/**
 * Replaces the site's data with the backup's. Everything is uploaded to one side
 * first; the swap is a single all-or-nothing step at the end, so stopping
 * or losing the connection part-way changes nothing.
 */
export async function restoreBackup(b: Backup, confirm: string, progress: Progress) {
  const missing = await missingImages(Object.keys(b.images));
  let done = 0;
  for (let i = 0; i < missing.length; i += 24) {
    const files = b.read(missing.slice(i, i + 24));
    await inParallel([...files], async ([hash, data]) => {
      await send(`/api/media/${hash}`, { method: "PUT", headers: { "Content-Type": b.images[hash] }, body: data as Uint8Array<ArrayBuffer> }, "Couldn't upload the pictures. Nothing was changed; try again.");
      progress(`Uploading pictures… ${++done} of ${missing.length}`);
    });
  }
  await post("restore", "DELETE", {}); // leftovers of a restore that was stopped
  const counts: Record<string, number> = {};
  const work = Object.entries(b.tables).flatMap(([table, rows]) => {
    counts[table] = rows.length;
    return chunks(rows).map((part, n) => ({ table, n, rows: part }));
  });
  let sent = 0;
  await inParallel(work, async (w) => {
    await post("restore", "PUT", w);
    progress(`Uploading your data… ${Math.round((++sent / work.length) * 100)}%`);
  });
  progress("Putting it in place…");
  // Sent once: a retry after a lost answer would find the uploaded copy already used.
  await api("restore", "POST", { counts, confirm }).catch((err) => {
    throw err instanceof TypeError ? new Error("The connection dropped at the last step. Reload the page and check whether your data is back before trying again.") : err;
  });
}
