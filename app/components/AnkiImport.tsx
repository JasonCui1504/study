"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import type { InitSqlJsStatic, SqlJsStatic } from "sql.js";
import { guessSection, parseAnki, type AnkiNote, type AnkiPackage } from "../../lib/anki";
import { linkImages, uploadImages, usedImages } from "../../lib/anki-media";
import { clozeNumbers } from "../../lib/cards";
import SectionSelect from "./SectionSelect";
import { api, btnCls, errMsg, inputCls, labelCls } from "../ui";

// Import an Anki package. The file is read entirely in the browser (it can be
// hundreds of MB with media); only the card text, scheduling and the images
// the cards use are sent, in batches. With `deck` set, everything goes into that deck; otherwise Anki's
// decks become decks here (at a chosen depth), or everything into one deck.

type Deck = { id: number; name: string };
// sql.js (SQLite compiled to WebAssembly) is served from /public rather than
// bundled: its loader references Node's fs, which the browser bundle can't resolve.
const SQLJS = "/vendor/sql-wasm-1.13.0.js";
const WASM = "/vendor/sql-wasm-1.13.0.wasm";
const BATCH = 400;

const cardCount = (n: AnkiNote) => clozeNumbers(n.front).length || 1;
const deckName = (path: string[], depth: number) => path.slice(0, depth).join(" › ") || "Imported";

let sqlJs: Promise<SqlJsStatic> | null = null;
function loadSqlJs(): Promise<SqlJsStatic> {
  sqlJs ??= new Promise<SqlJsStatic>((resolve, reject) => {
    const w = window as unknown as { initSqlJs?: InitSqlJsStatic };
    const start = () => w.initSqlJs!({ locateFile: () => WASM }).then(resolve, reject);
    if (w.initSqlJs) return start();
    const s = document.createElement("script");
    s.src = SQLJS;
    s.onload = start;
    s.onerror = () => reject(new Error("Couldn't load the Anki reader. Check your connection and try again."));
    document.head.appendChild(s);
  }).catch((err) => {
    sqlJs = null;
    throw err;
  });
  return sqlJs;
}

export default function AnkiImport({ deck, decks = [] }: { deck?: Deck; decks?: Deck[] }) {
  const router = useRouter();
  const [file, setFile] = useState("");
  const [pkg, setPkg] = useState<AnkiPackage | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"anki" | "one">(deck ? "one" : "anki");
  const [depth, setDepth] = useState(1);
  const [target, setTarget] = useState<string>(deck ? String(deck.id) : "new");
  const [newName, setNewName] = useState("");
  const [sections, setSections] = useState<Record<string, string>>({});
  const [keepProgress, setKeepProgress] = useState(true);
  const [keepTags, setKeepTags] = useState(true);
  const [keepSuspended, setKeepSuspended] = useState(true);
  const [keepImages, setKeepImages] = useState(true);
  const bytes = useRef<Uint8Array | null>(null);
  const [progress, setProgress] = useState<{ what: "images" | "cards"; done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ cards: number; duplicates: number; updated: number; named: number; lostImages: number; decks: Deck[] } | null>(null);

  const maxDepth = useMemo(() => Math.max(1, ...(pkg?.notes.map((n) => n.deck.length) ?? [1])), [pkg]);
  const groups = useMemo(() => {
    const m = new Map<string, AnkiNote[]>();
    for (const n of pkg?.notes ?? []) {
      const name = mode === "anki" ? deckName(n.deck, depth) : "";
      m.set(name, [...(m.get(name) ?? []), n]);
    }
    return [...m.entries()].map(([name, notes]) => ({ name, notes, cards: notes.reduce((a, n) => a + cardCount(n), 0) }));
  }, [pkg, mode, depth]);
  const totalCards = groups.reduce((a, g) => a + g.cards, 0);

  async function read(f: File) {
    setError("");
    setPkg(null);
    setResult(null);
    setReading(true);
    setFile(f.name);
    try {
      const SQL = await loadSqlJs();
      const p = parseAnki((bytes.current = new Uint8Array(await f.arrayBuffer())), SQL);
      if (!p.notes.length) throw new Error("No cards found in that file.");
      // Start at the first deck level that actually splits the cards.
      let d = 1;
      const max = Math.max(...p.notes.map((n) => n.deck.length));
      while (d < max && new Set(p.notes.map((n) => deckName(n.deck, d))).size === 1) d++;
      setDepth(d);
      setNewName(f.name.replace(/\.(apkg|colpkg)$/i, ""));
      setPkg(p);
    } catch (err) {
      setError(errMsg(err, "Couldn't read that file."));
    } finally {
      setReading(false);
    }
  }

  async function run() {
    if (!pkg) return;
    setError("");
    const used = keepImages && bytes.current ? usedImages(pkg.notes) : [];
    setProgress(used.length ? { what: "images", done: 0, total: used.length } : { what: "cards", done: 0, total: totalCards });
    let cards = 0;
    let updated = 0;
    let duplicates = 0;
    let named = 0;
    const touched: Deck[] = [];
    try {
      // Images first, so no card ever points at one that isn't there yet.
      const images = used.length ? await uploadImages(bytes.current!, pkg.images, used, (done) => setProgress({ what: "images", done, total: used.length })) : new Map<number, string>();
      setProgress({ what: "cards", done: 0, total: totalCards });
      const upload = await api<{ id: number }>("uploads", "POST", { name: file });
      for (const g of groups) {
        let deckId: number;
        let name: string;
        if (mode === "one" && target !== "new") {
          deckId = Number(target);
          name = deck?.name ?? decks.find((d) => d.id === deckId)?.name ?? "";
        } else {
          name = mode === "one" ? newName.trim() || "Anki import" : g.name;
          const existing = decks.find((d) => d.name.toLowerCase() === name.toLowerCase());
          deckId = existing?.id ?? (await api<{ id: number }>("decks", "POST", { name, section: sections[g.name] ?? guessSection(name) })).id;
        }
        touched.push({ id: deckId, name });
        for (let i = 0; i < g.notes.length; i += BATCH) {
          const batch = g.notes.slice(i, i + BATCH).map((n) => ({
            ext_id: n.ext_id,
            front: linkImages(n.front, images),
            back: linkImages(n.back, images),
            extra: linkImages(n.extra, images),
            tags: keepTags ? n.tags : "",
            schedule: keepProgress ? n.schedule : {},
            suspended: keepSuspended ? n.suspended : [],
          }));
          const r = await api<{ cards: number; duplicates: number; updated: number; named: number }>("cards/import-anki", "POST", { deck_id: deckId, upload_id: upload.id, keep_progress: keepProgress, notes: batch });
          cards += r.cards;
          duplicates += r.duplicates;
          updated += r.updated;
          named += r.named;
          setProgress((p) => p && { ...p, done: Math.min(p.total, p.done + g.notes.slice(i, i + BATCH).reduce((a, n) => a + cardCount(n), 0)) });
        }
      }
      setResult({ cards, duplicates, updated, named, lostImages: used.length - images.size, decks: touched });
      setPkg(null);
      bytes.current = null;
      router.refresh();
    } catch (err) {
      setError(`${errMsg(err)}${cards ? ` (${cards} cards were imported before this; importing again skips them).` : ""}`);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-subtle">
        In Anki: <em>File → Export…</em>, choose <b>Anki Deck Package (.apkg)</b>, tick <em>Include scheduling information</em> to bring your review progress, and save. Then pick the file
        here. It&apos;s read in your browser. Tick <em>Include media</em> too if you want the cards&apos; images; audio isn&apos;t imported.
      </p>
      <input
        type="file"
        accept=".apkg,.colpkg"
        disabled={reading || !!progress}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) read(f);
          e.target.value = "";
        }}
        className="block text-sm text-faint file:mr-3 file:rounded file:border file:border-line file:bg-lift file:px-3 file:py-1.5 file:text-sm file:text-prose"
      />
      {reading && <p className="text-sm text-faint">Reading {file}…</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      {pkg && !progress && (
        <div className="space-y-3 rounded-lg border border-line bg-canvas/40 p-3">
          <p className="text-sm text-prose">
            <b>{file}</b>: {pkg.notes.length.toLocaleString()} notes → {totalCards.toLocaleString()} cards
            {pkg.noteTypes.length > 0 && <span className="text-faint"> · note types: {pkg.noteTypes.join(", ")}</span>}
          </p>
          <ul className="space-y-0.5 text-xs text-faint">
            <li>{pkg.scheduled ? `${pkg.scheduled.toLocaleString()} ${pkg.scheduled === 1 ? "card has" : "cards have"} review history.` : "No review history in this file (all cards start as new)."}</li>
            {pkg.withImages > 0 && <li>{pkg.withImages.toLocaleString()} {pkg.withImages === 1 ? "note has" : "notes have"} images ({pkg.images.length.toLocaleString()} in all).</li>}
            {pkg.missingImages > 0 && (
              <li>
                {pkg.missingImages.toLocaleString()} {pkg.missingImages === 1 ? "image isn't" : "images aren't"} in this file. If that&apos;s most of them, export again from Anki with <em>Include media</em> ticked.
              </li>
            )}
            {pkg.withAudio > 0 && <li>{pkg.withAudio.toLocaleString()} {pkg.withAudio === 1 ? "note has" : "notes have"} audio, which won&apos;t come across.</li>}
            {pkg.skipped > 0 && <li>{pkg.skipped.toLocaleString()} skipped (image occlusion or empty).</li>}
          </ul>

          {!deck && (
            <div className="flex flex-wrap gap-4 text-sm text-subtle">
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === "anki"} onChange={() => setMode("anki")} className="accent-[#4a7c59]" /> Keep Anki&apos;s decks
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === "one"} onChange={() => setMode("one")} className="accent-[#4a7c59]" /> Everything into one deck
              </label>
            </div>
          )}

          {mode === "anki" && (
            <div className="space-y-2">
              {maxDepth > 1 && (
                <label className="flex items-center gap-2 text-sm text-subtle">
                  Split by deck level
                  <select value={depth} onChange={(e) => setDepth(Number(e.target.value))} className={inputCls}>
                    {Array.from({ length: maxDepth }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d === 1 ? "1 (top-level decks)" : d === maxDepth ? `${d} (every subdeck)` : d}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p className={labelCls}>{groups.length} decks</p>
              <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {groups.map((g) => {
                  const exists = decks.some((d) => d.name.toLowerCase() === g.name.toLowerCase());
                  return (
                    <li key={g.name} className="flex items-center gap-2 text-sm">
                      <span className="min-w-0 flex-1 truncate text-prose" title={g.name}>
                        {g.name}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-faint">
                        {g.cards} {g.cards === 1 ? "card" : "cards"}
                      </span>
                      {exists ? (
                        <span className="w-40 shrink-0 text-right text-xs text-faint">adds to your deck</span>
                      ) : (
                        <SectionSelect
                          value={sections[g.name] ?? guessSection(g.name)}
                          onChange={(v) => setSections((s) => ({ ...s, [g.name]: v }))}
                          emptyLabel="Mixed"
                          className="w-40 shrink-0 py-1 text-xs"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {mode === "one" && !deck && (
            <div className="flex flex-wrap items-center gap-2">
              <select value={target} onChange={(e) => setTarget(e.target.value)} className={inputCls}>
                <option value="new">New deck…</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              {target === "new" && <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Deck name" className={`${inputCls} flex-1`} />}
            </div>
          )}
          {deck && (
            <p className="text-sm text-subtle">
              Into <b className="text-prose">{deck.name}</b>.
            </p>
          )}

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-subtle">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={keepProgress && pkg.scheduled > 0} disabled={!pkg.scheduled} onChange={(e) => setKeepProgress(e.target.checked)} className="accent-[#4a7c59]" />
              Keep review progress
            </label>
            {pkg.images.length > 0 && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={keepImages} onChange={(e) => setKeepImages(e.target.checked)} className="accent-[#4a7c59]" />
                Include images
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={keepSuspended} onChange={(e) => setKeepSuspended(e.target.checked)} className="accent-[#4a7c59]" />
              Keep suspended cards suspended
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={keepTags} onChange={(e) => setKeepTags(e.target.checked)} className="accent-[#4a7c59]" />
              Keep tags
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={run} disabled={mode === "one" && target === "new" && !newName.trim()} className={btnCls}>
              Import {totalCards.toLocaleString()} cards
            </button>
            <button onClick={() => setPkg(null)} className="text-sm text-faint hover:text-prose">
              Cancel
            </button>
          </div>
        </div>
      )}

      {progress && (
        <div>
          <p className="text-sm text-subtle">
            {progress.what === "images" ? "Adding images" : "Importing"}… {progress.done.toLocaleString()} / {progress.total.toLocaleString()} {progress.what}
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lift">
            <div className="h-full rounded-full bg-[#4a7c59] transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
        </div>
      )}

      {result && (
        <div className="rounded-lg border border-[#3f8f56]/50 bg-[#3f8f56]/10 p-3 text-sm text-prose">
          Imported {result.cards.toLocaleString()} cards
          {result.duplicates > 0 && <span className="text-faint"> ({result.duplicates.toLocaleString()} notes were already here and were skipped)</span>}.{" "}
          {result.updated > 0 && <>Added images to {result.updated.toLocaleString()} {result.updated === 1 ? "note" : "notes"} already here. </>}
          {result.named > 0 && <>Saved this file&apos;s name on {result.named.toLocaleString()} {result.named === 1 ? "card" : "cards"} already here. </>}
          {result.lostImages > 0 && <>{result.lostImages.toLocaleString()} {result.lostImages === 1 ? "image" : "images"} couldn&apos;t be read and {result.lostImages === 1 ? "was" : "were"} left out. </>}
          {[...new Map(result.decks.map((d) => [d.id, d])).values()].slice(0, 8).map((d, i) => (
            <span key={d.id}>
              {i > 0 && " · "}
              <Link href={`/decks/${d.id}`} className="text-accent hover:underline">
                {d.name}
              </Link>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
