import { unzipSync } from "fflate";
import { decompress } from "fzstd";
import type { Database, SqlJsStatic } from "sql.js";
import { fromHtml } from "./anki-html";

// Reads an Anki package (.apkg, or a whole-collection .colpkg) in the browser:
// unzip, un-zstd the newer collection format, open the SQLite file with
// sql.js, and turn every note into the cards this app uses. Basic-style note
// types are rendered through their card templates (so a "Basic and reversed"
// note becomes two cards); cloze note types keep their {{c1::…}} text and
// become one card per cloze here too. Review progress comes along when the
// export included scheduling. Images become ![](anki-image:N) references, which
// the importer uploads and links (lib/anki-media.ts). Audio is not imported.

/** One card's memory state, in the app's FSRS columns. */
export type AnkiSched = {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
};

export type AnkiNote = {
  /** The Anki note's guid, plus ":<template>" for non-cloze cards. Used to skip re-imports. */
  ext_id: string;
  /** Anki deck path, e.g. ["MCAT", "Biology", "Enzymes"]. */
  deck: string[];
  front: string;
  back: string;
  extra: string;
  tags: string;
  /** Keyed by cloze number (0 for a basic card). Missing = new card. */
  schedule: Record<number, AnkiSched>;
  /** Cloze numbers (0 for basic) that were suspended in Anki. */
  suspended: number[];
};

/** An image file in the package: its name in Anki and its entry in the zip. */
export type AnkiImage = { name: string; entry: string };

export type AnkiPackage = {
  notes: AnkiNote[];
  /** Images the notes use; N in anki-image:N is the position here. */
  images: AnkiImage[];
  /** Notes left out: image occlusion, empty fronts. */
  skipped: number;
  /** Notes with at least one image from the package. */
  withImages: number;
  /** Image files the notes mention that aren't in the package. */
  missingImages: number;
  /** Notes with audio (not imported). */
  withAudio: number;
  noteTypes: string[];
  scheduled: number;
};

type NoteType = { name: string; cloze: boolean; fields: string[]; tmpls: { ord: number; q: string; a: string }[] };

// Minimal protobuf reader (the newer schema stores note type and template config as protobuf).
function protobuf(buf: Uint8Array): Map<number, (number | Uint8Array)[]> {
  const out = new Map<number, (number | Uint8Array)[]>();
  let i = 0;
  const varint = () => {
    let v = 0;
    let mul = 1;
    while (i < buf.length) {
      const b = buf[i++];
      v += (b & 0x7f) * mul;
      if (b < 0x80) break;
      mul *= 128;
    }
    return v;
  };
  while (i < buf.length) {
    const key = varint();
    const field = Math.floor(key / 8);
    const wire = key & 7;
    let val: number | Uint8Array;
    if (wire === 0) val = varint();
    else if (wire === 2) {
      const len = varint();
      val = buf.subarray(i, i + len);
      i += len;
    } else if (wire === 1) {
      i += 8;
      continue;
    } else if (wire === 5) {
      i += 4;
      continue;
    } else break;
    const seen = out.get(field);
    if (seen) seen.push(val);
    else out.set(field, [val]);
  }
  return out;
}

const utf8 = new TextDecoder();
const pbString = (m: Map<number, (number | Uint8Array)[]>, f: number) => {
  const v = m.get(f)?.[0];
  return v instanceof Uint8Array ? utf8.decode(v) : "";
};

function rows(db: Database, sql: string): Record<string, unknown>[] {
  const res = db.exec(sql);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i]])));
}

const hasTable = (db: Database, name: string) => rows(db, `SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${name}'`).length > 0;

function noteTypes(db: Database): Map<number, NoteType> {
  const out = new Map<number, NoteType>();
  if (hasTable(db, "notetypes") && rows(db, "SELECT COUNT(*) AS n FROM notetypes")[0]?.n) {
    for (const r of rows(db, "SELECT id, name, config FROM notetypes")) {
      const kind = protobuf((r.config as Uint8Array) ?? new Uint8Array()).get(1)?.[0];
      out.set(Number(r.id), { name: String(r.name), cloze: kind === 1, fields: [], tmpls: [] });
    }
    for (const r of rows(db, "SELECT ntid, ord, name FROM fields ORDER BY ntid, ord")) out.get(Number(r.ntid))?.fields.push(String(r.name));
    for (const r of rows(db, "SELECT ntid, ord, config FROM templates ORDER BY ntid, ord")) {
      const m = protobuf((r.config as Uint8Array) ?? new Uint8Array());
      out.get(Number(r.ntid))?.tmpls.push({ ord: Number(r.ord), q: pbString(m, 1), a: pbString(m, 2) });
    }
    return out;
  }
  const raw = rows(db, "SELECT models FROM col")[0]?.models;
  const models = raw ? (JSON.parse(String(raw)) as Record<string, { name: string; type: number; flds: { name: string; ord: number }[]; tmpls: { ord: number; qfmt: string; afmt: string }[] }>) : {};
  for (const [id, m] of Object.entries(models)) {
    out.set(Number(id), {
      name: m.name,
      cloze: m.type === 1,
      fields: [...m.flds].sort((a, b) => a.ord - b.ord).map((f) => f.name),
      tmpls: m.tmpls.map((t) => ({ ord: t.ord, q: t.qfmt, a: t.afmt })),
    });
  }
  return out;
}

function deckNames(db: Database): Map<number, string[]> {
  const out = new Map<number, string[]>();
  if (hasTable(db, "decks")) {
    for (const r of rows(db, "SELECT id, name FROM decks")) out.set(Number(r.id), String(r.name).split(/\x1f|::/));
    if (out.size) return out;
  }
  const raw = rows(db, "SELECT decks FROM col")[0]?.decks;
  const decks = raw ? (JSON.parse(String(raw)) as Record<string, { name: string }>) : {};
  for (const [id, d] of Object.entries(decks)) out.set(Number(id), d.name.split("::"));
  return out;
}

const filled = (v: string | undefined) => !!v && v.replace(/<[^>]*>|&nbsp;|\s/g, "") !== "";

/** Anki's template language, enough for real decks: fields, filters, {{#…}}/{{^…}} sections, FrontSide. */
function renderTemplate(tmpl: string, fields: Record<string, string>, opts: { frontSide?: string; cloze?: "keep" | "drop" } = {}): string {
  let t = tmpl;
  for (let pass = 0; pass < 5; pass++) {
    const next = t.replace(/\{\{([#^])\s*([^}]+?)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g, (_, k: string, name: string, inner: string) =>
      (k === "#") === filled(fields[name.split(":").pop()!.trim()]) ? inner : ""
    );
    if (next === t) break;
    t = next;
  }
  return t.replace(/\{\{([^#^/][^}]*)\}\}/g, (_, raw: string) => {
    const parts = raw.split(":").map((p) => p.trim());
    const name = parts.pop()!;
    const filters = parts;
    if (name === "FrontSide") return opts.frontSide ?? "";
    if (filters.includes("type")) return "";
    if (filters.includes("cloze")) return opts.cloze === "drop" ? "" : (fields[name] ?? "");
    return fields[name] ?? "";
  });
}

function backPart(html: string, usedFrontSide: boolean): string {
  if (!usedFrontSide) return html;
  const parts = html.split(/<hr[^>]*id\s*=\s*["']?answer["']?[^>]*>/i);
  return parts[parts.length - 1];
}

function schedule(
  c: { type: number; queue: number; due: number; ivl: number; factor: number; reps: number; lapses: number; data: string },
  crt: number,
  lastReview: number | undefined
): AnkiSched | null {
  if (c.type === 0) return null;
  // Review due dates are day numbers from the collection's creation; learning steps are epoch seconds.
  const dueMs = c.due > 1e8 ? c.due * 1000 : (crt + c.due * 86400) * 1000;
  let mem: { s?: number; d?: number } = {};
  try {
    mem = c.data ? JSON.parse(c.data) : {};
  } catch {}
  const ivl = Math.max(0, c.ivl);
  const stability = Number.isFinite(mem.s) && mem.s! > 0 ? mem.s! : Math.max(ivl, 0.5);
  const difficulty = Number.isFinite(mem.d) && mem.d! > 0 ? mem.d! : c.factor ? Math.min(10, Math.max(1, 5 + (2500 - c.factor) / 200)) : 5;
  const last = lastReview ?? (c.type === 2 ? dueMs - ivl * 86400000 : null);
  return {
    due: new Date(dueMs).toISOString(),
    stability,
    difficulty,
    elapsed_days: ivl,
    scheduled_days: ivl,
    reps: Math.max(0, c.reps),
    lapses: Math.max(0, c.lapses),
    state: c.type === 2 ? 2 : c.type === 3 ? 3 : 1,
    last_review: last ? new Date(last).toISOString() : null,
  };
}

// Newer packages zstd-compress each file; older ones store them as they are.
const unzstd = (b: Uint8Array) => (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd ? decompress(b) : b);

/** The package's media list: file name → zip entry. JSON in older packages, protobuf in newer ones. */
function mediaEntries(raw: Uint8Array | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!raw?.length) return out;
  try {
    const list = unzstd(raw);
    if (list[0] === 0x7b) {
      for (const [entry, name] of Object.entries(JSON.parse(utf8.decode(list)) as Record<string, string>)) out.set(name.normalize("NFC"), entry);
    } else {
      (protobuf(list).get(1) ?? []).forEach((m, i) => {
        if (m instanceof Uint8Array) out.set(pbString(protobuf(m), 1).normalize("NFC"), String(i));
      });
    }
  } catch {}
  return out;
}

/** Reads the given images out of the package, by zip entry. Unreadable ones are left out. */
export function readAnkiImages(file: Uint8Array, images: AnkiImage[]): Map<string, Uint8Array> {
  const want = new Set(images.map((m) => m.entry));
  const out = new Map<string, Uint8Array>();
  for (const [entry, data] of Object.entries(unzipSync(file, { filter: (f) => want.has(f.name) }))) {
    try {
      out.set(entry, unzstd(data));
    } catch {}
  }
  return out;
}

export function parseAnki(file: Uint8Array, SQL: SqlJsStatic): AnkiPackage {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(file, { filter: (f) => f.name.startsWith("collection.") || f.name === "media" });
  } catch {
    throw new Error("That isn't an Anki package (.apkg or .colpkg).");
  }
  const bytes = files["collection.anki21b"] ? decompress(files["collection.anki21b"]) : (files["collection.anki21"] ?? files["collection.anki2"]);
  if (!bytes) throw new Error("No Anki collection inside that file.");
  const db = new SQL.Database(bytes);
  try {
    const types = noteTypes(db);
    const decks = deckNames(db);
    const crt = Number(rows(db, "SELECT crt FROM col")[0]?.crt ?? 0);
    const lastRev = new Map<number, number>();
    if (hasTable(db, "revlog")) for (const r of rows(db, "SELECT cid, MAX(id) AS t FROM revlog GROUP BY cid")) lastRev.set(Number(r.cid), Number(r.t));

    type CardRow = { id: number; nid: number; did: number; ord: number; type: number; queue: number; due: number; ivl: number; factor: number; reps: number; lapses: number; data: string };
    const cardsByNote = new Map<number, CardRow[]>();
    const cardCols = rows(db, "PRAGMA table_info(cards)").map((r) => String(r.name));
    const dataCol = cardCols.includes("data") ? "data" : "'' AS data";
    for (const r of rows(db, `SELECT id, nid, did, ord, type, queue, due, ivl, factor, reps, lapses, ${dataCol} FROM cards ORDER BY nid, ord`)) {
      const c = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === "data" ? String(v ?? "") : Number(v)])) as unknown as CardRow;
      cardsByNote.set(c.nid, [...(cardsByNote.get(c.nid) ?? []), c]);
    }

    const out: AnkiNote[] = [];
    const media = mediaEntries(files.media);
    const images: AnkiImage[] = [];
    const imageIndex = new Map<string, number>();
    const missing = new Set<string>();
    const image = (src: string): string => {
      // File names in fields may be HTML-escaped or percent-encoded.
      const plainName = src.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").normalize("NFC");
      let name = plainName;
      if (!media.has(name)) {
        try {
          name = decodeURIComponent(plainName).normalize("NFC");
        } catch {}
      }
      const entry = media.get(name);
      if (entry === undefined) {
        if (name && !name.startsWith("data:")) missing.add(name);
        return "";
      }
      let i = imageIndex.get(name);
      if (i === undefined) {
        i = images.push({ name, entry }) - 1;
        imageIndex.set(name, i);
      }
      return `![](anki-image:${i})`;
    };
    const used = new Set<string>();
    const typeNames = new Set<string>();
    let skipped = 0;
    let withImages = 0;
    let withAudio = 0;
    let scheduled = 0;
    for (const n of rows(db, "SELECT id, guid, mid, flds, tags FROM notes ORDER BY id")) {
      const nt = types.get(Number(n.mid));
      const cards = cardsByNote.get(Number(n.id)) ?? [];
      if (!nt || !cards.length) {
        skipped++;
        continue;
      }
      const values = String(n.flds).split("\x1f");
      const fields: Record<string, string> = Object.fromEntries(nt.fields.map((f, i) => [f, values[i] ?? ""]));
      if (/\[sound:/i.test(String(n.flds))) withAudio++;
      const deck = decks.get(cards[0].did) ?? ["Imported"];
      const tags = String(n.tags ?? "").trim().replace(/\s+/g, " ").slice(0, 500);
      const sched: Record<number, AnkiSched> = {};
      const suspended: number[] = [];
      typeNames.add(nt.name);

      if (nt.cloze) {
        const tmpl = nt.tmpls[0] ?? { q: `{{cloze:${nt.fields[0]}}}`, a: "" };
        const clozeField = /\{\{[^}]*cloze:\s*([^}]+?)\s*\}\}/.exec(tmpl.q)?.[1] ?? nt.fields[0];
        const raw = fields[clozeField] ?? "";
        if (/image-occlusion:/i.test(raw)) {
          skipped++;
          continue;
        }
        const front = fromHtml(raw, image);
        if (!front) {
          skipped++;
          continue;
        }
        const extra = fromHtml(backPart(renderTemplate(tmpl.a, fields, { cloze: "drop", frontSide: "" }), /\{\{\s*FrontSide\s*\}\}/.test(tmpl.a)), image);
        for (const c of cards) {
          const s = schedule(c, crt, lastRev.get(c.id));
          if (s) {
            sched[c.ord + 1] = s;
            scheduled++;
          }
          if (c.queue === -1) suspended.push(c.ord + 1);
        }
        if (`${front}${extra}`.includes("(anki-image:")) withImages++;
        out.push({ ext_id: String(n.guid), deck, front, back: "", extra, tags, schedule: sched, suspended });
        continue;
      }

      let hasImage = false;
      for (const c of cards) {
        const tmpl = nt.tmpls.find((t) => t.ord === c.ord) ?? nt.tmpls[0];
        if (!tmpl) continue;
        const q = renderTemplate(tmpl.q, fields);
        const front = fromHtml(q, image);
        const back = fromHtml(backPart(renderTemplate(tmpl.a, fields, { frontSide: q }), /\{\{\s*FrontSide\s*\}\}/.test(tmpl.a)), image);
        const ext = `${n.guid}:${c.ord}`;
        if (!front || used.has(ext)) {
          skipped++;
          continue;
        }
        used.add(ext);
        hasImage ||= `${front}${back}`.includes("(anki-image:");
        const s = schedule(c, crt, lastRev.get(c.id));
        if (s) scheduled++;
        out.push({
          ext_id: ext,
          deck: decks.get(c.did) ?? deck,
          front,
          back,
          extra: "",
          tags,
          schedule: s ? { 0: s } : {},
          suspended: c.queue === -1 ? [0] : [],
        });
      }
      if (hasImage) withImages++;
    }
    return { notes: out, images, skipped, withImages, missingImages: missing.size, withAudio, noteTypes: [...typeNames], scheduled };
  } finally {
    db.close();
  }
}

/** A guess at the MCAT section from a deck name, for the decks the import creates. */
export function guessSection(name: string): string {
  const n = name.toLowerCase();
  if (/\bcars\b|critical analysis/.test(n)) return "cars";
  if (/psych|soc(iology)?\b|p\/s|behavior/.test(n)) return "ps";
  if (/bio ?chem|biochemistry|\bbio|b\/b|genetic|physiology|anatomy|cell/.test(n)) return "bb";
  if (/chem|phys|organic|\borgo\b|c\/p|math/.test(n)) return "cp";
  return "";
}
