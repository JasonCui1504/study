import type { Grade } from "ts-fsrs";
import { api } from "../app/ui";
import { FSRS_FIELDS, fsrsValues, intervalMix, previews, scheduler, toFsrs, type CardRow } from "./cards";
import { mediaHashes } from "./media";
import { localDate } from "./time";

// Decks kept on this device for studying without a connection (browser only).
//   IndexedDB "study-offline": the downloaded decks and cards, the grades not
//     yet sent to the server, and today's limits.
//   Cache "study-media": the cards' images. Cache "study-shell": the /offline
//     page itself. public/sw.js serves both when there's no connection.

export type OfflineDeck = { id: number; name: string; section: string; own: number; suspended?: number; cards: number; images: number; missing: number; at: number };
type Limits = { new_per_day: number; max_reviews: number; retention: number };
/** Cards introduced and reviewed today, so the daily limits hold offline too. */
type Day = { date: string; fresh: number; old: number };
type Fsrs = Pick<CardRow, (typeof FSRS_FIELDS)[number]>;
type Pending = { uid: string; card_id: number; rating: Grade; at: string; duration_ms: number; prev: Fsrs };
export type ServerDeck = { id: number; name: string; section: string; suspended: number; total: number };
type DeckInfo = Omit<ServerDeck, "total"> & { own: number };
type Overview = { decks: ServerDeck[]; limits: Limits; day: Day };

export const MEDIA_CACHE = "study-media";
const SHELL_CACHE = "study-shell";
const SHELL = "/offline";
const REFRESH_MS = 30 * 60_000;
const DEFAULT_LIMITS: Limits = { new_per_day: 20, max_reviews: 250, retention: 0.9 };

/** Fired on window whenever downloads or unsent reviews change. */
export const OFFLINE_EVENT = "offline:change";
const changed = () => window.dispatchEvent(new Event(OFFLINE_EVENT));

export const offlineSupported = () => typeof indexedDB !== "undefined" && "caches" in window && "serviceWorker" in navigator;

// ─── IndexedDB ──────────────────────────────────────────────────

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("study-offline", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("decks", { keyPath: "id" });
      r.result.createObjectStore("cards", { keyPath: "id" }).createIndex("deck", "deck_id");
      r.result.createObjectStore("queue", { keyPath: "uid" });
      r.result.createObjectStore("meta");
    };
    r.onsuccess = () => {
      r.result.onclose = () => (opening = null);
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

const ask = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

type Stores = "decks" | "cards" | "queue" | "meta";
/** Runs `fn` in one transaction and resolves once it's saved. `fn` may only await requests on it. */
async function tx<T>(stores: Stores[], mode: IDBTransactionMode, fn: (s: (name: Stores) => IDBObjectStore) => Promise<T>): Promise<T> {
  const t = (await open()).transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onabort = () => reject(t.error ?? new Error("Couldn't save on this device"));
  });
  done.catch(() => {});
  try {
    const out = await fn((n) => t.objectStore(n));
    await done;
    return out;
  } catch (err) {
    try {
      t.abort();
    } catch {}
    throw err;
  }
}

// One tab at a time syncs, refreshes or undoes.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request("study-offline", fn) as Promise<T>;
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
}

export const offlineDecks = () => tx(["decks"], "readonly", (s) => ask<OfflineDeck[]>(s("decks").getAll())).then((d) => d.sort((a, b) => a.name.localeCompare(b.name)));
export const pendingCount = () => tx(["queue"], "readonly", (s) => ask(s("queue").count()));

// ─── Server ─────────────────────────────────────────────────────

/** Thrown when the login has expired: nothing is lost, it just can't sync yet. */
export class SignedOut extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/${path}`, init);
  if (res.status === 401) throw new SignedOut("Sign in again to sync.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
  return data as T;
}

export const overview = () => call<Overview>("offline");

async function saveOverview(o: Overview) {
  await tx(["meta", "queue"], "readwrite", async (s) => {
    s("meta").put(o.limits, "limits");
    // Unsent reviews aren't in the server's count yet, so keep ours until they are.
    if (!(await ask(s("queue").count()))) s("meta").put(o.day, "day");
  });
}

/** Keeps the /offline page and its scripts, so it opens without a connection. */
async function saveShell() {
  if (process.env.NODE_ENV !== "production") return;
  const page = await fetch(SHELL, { cache: "no-store" });
  if (!page.ok || page.redirected) throw new Error("Couldn't save the offline page");
  const html = await page.clone().text();
  const assets = [...new Set(html.match(/\/_next\/static\/[\w./~%()[\]-]+/g) ?? [])];
  const cache = await caches.open(SHELL_CACHE);
  const files = new Map<string, Response>();
  const get = async (url: string) => {
    if (files.has(url)) return;
    const res = (await cache.match(url)) ?? (await fetch(url));
    if (!res.ok) throw new Error("Couldn't save the offline page");
    files.set(url, res.clone());
    if (!url.endsWith(".css")) return;
    // Fonts are only named in the stylesheet.
    for (const m of (await res.text()).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      const u = new URL(m[1], new URL(url, location.origin));
      if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) await get(u.pathname);
    }
  };
  await Promise.all(assets.map(get));
  for (const [url, res] of files) await cache.put(url, res);
  await cache.put(SHELL, page); // last, so a saved page always has its scripts
  for (const req of await cache.keys()) {
    const { pathname } = new URL(req.url);
    if (pathname !== SHELL && !files.has(pathname)) await cache.delete(req);
  }
}

async function saveImages(hashes: string[], onProgress?: (done: number, total: number) => void): Promise<number> {
  const cache = await caches.open(MEDIA_CACHE);
  const queue = [...hashes];
  let done = 0;
  let missing = 0;
  onProgress?.(0, hashes.length);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let h = queue.shift(); h; h = queue.shift()) {
        const url = `/api/media/${h}`;
        if (!(await cache.match(url, { ignoreVary: true }))) {
          const res = await fetch(url);
          if (res.status === 401) throw new SignedOut("Sign in again to download.");
          if (res.ok) await cache.put(url, res);
          else if (res.status === 404) missing++;
          else throw new Error("Some images couldn't be downloaded. Try again.");
        }
        onProgress?.(++done, hashes.length);
      }
    })
  );
  return missing;
}

const imagesOf = (cards: CardRow[]) => [...new Set(cards.flatMap((c) => mediaHashes(`${c.front}\n${c.back}\n${c.extra}`)))];

/** Fetches a deck and its images, then swaps it in whole. */
async function fetchDeck(deckId: number, onProgress?: (done: number, total: number) => void) {
  const cards: CardRow[] = [];
  let deck: DeckInfo;
  for (let after = 0; ; after = cards[cards.length - 1].id) {
    const page = await call<{ deck: DeckInfo; cards: CardRow[]; more: boolean }>(`offline?deck=${deckId}&after=${after}`);
    deck = page.deck;
    cards.push(...page.cards);
    if (!page.more) break;
  }
  const images = imagesOf(cards);
  const missing = await saveImages(images, onProgress);
  await tx(["decks", "cards", "queue"], "readwrite", async (s) => {
    const waiting = new Set((await ask<Pending[]>(s("queue").getAll())).map((p) => p.card_id));
    const old = await ask<CardRow[]>(s("cards").index("deck").getAll(deckId));
    const keep = new Map(old.filter((c) => waiting.has(c.id)).map((c) => [c.id, c]));
    for (const c of old) s("cards").delete(c.id);
    // A card graded here since the last sync keeps its newer schedule.
    for (const c of cards) {
      const mine = keep.get(c.id);
      s("cards").put(mine ? { ...c, ...fields(mine) } : c);
    }
    s("decks").put({ id: deck.id, name: deck.name, section: deck.section, own: deck.own, suspended: deck.suspended, cards: cards.length, images: images.length, missing, at: Date.now() } satisfies OfflineDeck);
  });
}

async function dropDeck(deckId: number) {
  await tx(["decks", "cards"], "readwrite", async (s) => {
    for (const key of await ask(s("cards").index("deck").getAllKeys(deckId))) s("cards").delete(key);
    s("decks").delete(deckId);
  });
}

/** Deletes saved images no downloaded card uses, and the saved page once no decks are left. */
async function tidyCaches() {
  if (!(await offlineDecks()).length) await caches.delete(SHELL_CACHE);
  const used = new Set(imagesOf(await tx(["cards"], "readonly", (s) => ask<CardRow[]>(s("cards").getAll()))));
  const cache = await caches.open(MEDIA_CACHE);
  for (const req of await cache.keys()) if (!used.has(new URL(req.url).pathname.split("/").pop()!)) await cache.delete(req);
}

export async function downloadDeck(deckId: number, onProgress?: (done: number, total: number) => void) {
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  // Ask the browser not to clear this when space runs low.
  await navigator.storage?.persist?.().catch(() => false);
  try {
    await locked(async () => {
      await saveShell();
      await saveOverview(await overview());
      await fetchDeck(deckId, onProgress);
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "QuotaExceededError") {
      await tidyCaches().catch(() => {});
      throw new Error("There isn't enough space on this device for that deck.");
    }
    throw err;
  } finally {
    changed();
  }
}

/** Removes a deck from this device only. Reviews not sent yet stay queued. */
export async function removeDeck(deckId: number) {
  await locked(async () => {
    await dropDeck(deckId);
    await tidyCaches();
  });
  changed();
}

// ─── Sync ───────────────────────────────────────────────────────

async function push(): Promise<number> {
  const all = (await tx(["queue"], "readonly", (s) => ask<Pending[]>(s("queue").getAll()))).sort((a, b) => a.at.localeCompare(b.at));
  for (let i = 0; i < all.length; i += 100) {
    const batch = all.slice(i, i + 100);
    await call("offline/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviews: batch.map(({ uid, card_id, rating, at, duration_ms }) => ({ uid, card_id, rating, at, duration_ms })) }),
    });
    await tx(["queue"], "readwrite", async (s) => batch.forEach((p) => s("queue").delete(p.uid)));
  }
  return all.length;
}

/** Sends grades given offline. Returns how many were sent; throws if the server can't be reached. */
export async function sendReviews(): Promise<number> {
  if (!offlineSupported() || !(await pendingCount())) return 0;
  const n = await locked(push);
  if (n) changed();
  return n;
}

/** Sends pending grades, then brings downloaded decks up to date if they're older than half an hour (or `force`). */
export async function syncOffline(force = false): Promise<number> {
  if (!offlineSupported()) return 0;
  const decks = await offlineDecks();
  if (!decks.length) return sendReviews();
  const sent = await locked(async () => {
    const n = await push();
    const last = await tx(["meta"], "readonly", (s) => ask<number | undefined>(s("meta").get("refreshed")));
    if (!force && Date.now() - (last ?? 0) < REFRESH_MS) return n;
    const o = await overview();
    await saveOverview(o);
    for (const d of decks) {
      if (o.decks.some((x) => x.id === d.id)) await fetchDeck(d.id);
      else await dropDeck(d.id);
    }
    await tidyCaches();
    await saveShell();
    await tx(["meta"], "readwrite", async (s) => void s("meta").put(Date.now(), "refreshed"));
    return n;
  });
  changed();
  return sent;
}

// ─── Studying ───────────────────────────────────────────────────

const fields = (c: Fsrs) => Object.fromEntries(FSRS_FIELDS.map((f) => [f, c[f]])) as Fsrs;
const deviceToday = () => localDate(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Adds (or takes back) one review in today's count. Call inside a transaction on "meta". */
async function count(meta: IDBObjectStore, prevState: number, by: 1 | -1) {
  const date = deviceToday();
  const saved = await ask<Day | undefined>(meta.get("day"));
  const day = saved?.date === date ? saved : { date, fresh: 0, old: 0 };
  const key = prevState === 0 ? "fresh" : "old";
  meta.put({ ...day, [key]: Math.max(0, day[key] + by) }, "day");
}

const toQueue = (c: CardRow, names: Map<number, string>, retention: number) => ({
  id: c.id,
  kind: c.kind,
  front: c.front,
  back: c.back,
  extra: c.extra,
  cloze_index: c.cloze_index,
  topic_id: c.topic_id,
  deck_name: names.get(c.deck_id) ?? "",
  state: c.state,
  flagged: c.flagged,
  misses: c.lapses,
  previews: previews(c, retention),
});

/** The cards to study from this device, picked the way /api/review picks them. */
export async function offlineQueue(mode: string, deck: string) {
  const { decks, cards: saved, limits, day } = await tx(["decks", "cards", "meta"], "readonly", async (s) => {
    const [d, c, l, t] = await Promise.all([
      ask<OfflineDeck[]>(s("decks").getAll()),
      ask<CardRow[]>(deck ? s("cards").index("deck").getAll(Number(deck)) : s("cards").getAll()),
      ask<Limits | undefined>(s("meta").get("limits")),
      ask<Day | undefined>(s("meta").get("day")),
    ]);
    return { decks: d, cards: c, limits: l ?? DEFAULT_LIMITS, day: t };
  });
  const paused = new Set(decks.filter((d) => d.suspended).map((d) => d.id));
  const cards = deck && mode === "cram" ? saved : saved.filter((c) => !paused.has(c.deck_id));
  const names = new Map(decks.map((d) => [d.id, d.name]));
  const own = new Set(decks.filter((d) => d.own).map((d) => d.id));
  let rows: CardRow[];
  if (mode === "cram") {
    rows = cards
      .map((c) => ({ c, r: Math.random() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, 50)
      .map((x) => x.c);
  } else if (mode === "struggling") {
    rows = cards
      .filter((c) => c.state !== 0 && c.lapses > 0)
      .sort((a, b) => b.lapses - a.lapses || b.difficulty - a.difficulty)
      .slice(0, 100);
  } else {
    const now = new Date().toISOString();
    const done = day?.date === deviceToday() ? day : { fresh: 0, old: 0 };
    const due = cards
      .filter((c) => c.state !== 0 && c.due <= now)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, Math.max(0, limits.max_reviews - done.old));
    const fresh = cards
      .filter((c) => c.state === 0)
      .sort((a, b) => Number(own.has(b.deck_id)) - Number(own.has(a.deck_id)) || a.id - b.id)
      .slice(0, Math.max(0, limits.new_per_day - done.fresh));
    rows = intervalMix(due, fresh);
  }
  return rows.map((c) => toQueue(c, names, limits.retention));
}

/** Grades a card on this device and queues the grade for the server. */
export async function gradeOffline(cardId: number, rating: Grade, durationMs: number) {
  const out = await tx(["cards", "queue", "meta"], "readwrite", async (s) => {
    const [card, limits] = await Promise.all([ask<CardRow | undefined>(s("cards").get(cardId)), ask<Limits | undefined>(s("meta").get("limits"))]);
    if (!card) throw new Error("That card isn't on this device any more.");
    const { retention } = limits ?? DEFAULT_LIMITS;
    const now = new Date();
    const next = scheduler(retention).next(toFsrs(card), now, rating).card;
    const values = fsrsValues(next);
    const updated = { ...card, ...Object.fromEntries(FSRS_FIELDS.map((f, i) => [f, values[i]])) } as CardRow;
    s("cards").put(updated);
    s("queue").put({ uid: newId(), card_id: cardId, rating, at: now.toISOString(), duration_ms: durationMs, prev: fields(card) } satisfies Pending);
    await count(s("meta"), card.state, 1);
    return { due: next.due.toISOString(), previews: previews(updated, retention) };
  });
  changed();
  return out;
}

const newId = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Takes back the last grade of a card, whether or not it has been sent yet. */
export async function undoOffline(cardId: number) {
  await locked(async () => {
    const local = await tx(["cards", "queue", "meta"], "readwrite", async (s) => {
      const last = (await ask<Pending[]>(s("queue").getAll())).filter((p) => p.card_id === cardId).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (!last) return false;
      const card = await ask<CardRow | undefined>(s("cards").get(cardId));
      if (card) s("cards").put({ ...card, ...last.prev });
      s("queue").delete(last.uid);
      await count(s("meta"), last.prev.state, -1);
      return true;
    });
    if (local) return;
    const r = await call<{ prev: Fsrs }>("review/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ card_id: cardId }) });
    await updateCopy(cardId, r.prev, { state: r.prev.state, by: -1 });
  });
  changed();
}

/** After a change made online, keeps this device's copy of the card (if it has one) in step. */
export async function updateCopy(cardId: number, patch: Partial<CardRow>, review?: { state: number; by: 1 | -1 }) {
  if (!offlineSupported()) return;
  await tx(["cards", "meta"], "readwrite", async (s) => {
    if (review) await count(s("meta"), review.state, review.by);
    const card = await ask<CardRow | undefined>(s("cards").get(cardId));
    if (!card) return;
    if (patch.suspended) s("cards").delete(cardId);
    else s("cards").put({ ...card, ...patch });
  }).catch(() => {});
}

/** Brings which of this device's decks are suspended in line with `want` (deck id → suspended). */
export async function matchSuspended(want: Map<number, boolean>) {
  const differs = await tx(["decks"], "readwrite", async (s) => {
    let n = 0;
    for (const [id, suspended] of want) {
      const d = await ask<OfflineDeck | undefined>(s("decks").get(id));
      if (!d || !!d.suspended === suspended) continue;
      s("decks").put({ ...d, suspended: suspended ? 1 : 0 });
      n++;
    }
    return n;
  });
  if (differs) changed();
}

/** Suspends or resumes decks on the site, and in this device's copies straight away. */
export async function setDecksSuspended(ids: number[], suspended: boolean) {
  await api("decks/suspend", "POST", { ids, suspended });
  if (!offlineSupported()) return;
  const want = new Map(ids.map((id) => [id, suspended]));
  await matchSuspended(want).catch(() => {});
  // A refresh already under way may have read the old state and be about to save it, so check again after it.
  void locked(async () => matchSuspended(new Map((await overview()).decks.filter((d) => want.has(d.id)).map((d) => [d.id, !!d.suspended])))).catch(() => {});
}
