import type { AnkiImage, AnkiNote } from "./anki";
import { readAnkiImages } from "./anki";
import { MEDIA_MAX, MEDIA_TYPES, mediaMarkup } from "./media";

// Browser side of card images: shrink and upload a screenshot, or, for an Anki
// import, take them out of the package a few at a time, shrink the big ones, and upload those the server doesn't have yet.

const BATCH = 24;
const PARALLEL = 4;
const MAX_SIDE = 1400;
/** Files under this size are kept as they are. */
const SMALL = 150 * 1024;

const REF = /!\[\]\(anki-image:(\d+)\)/g;

/** Indexes of the package images these notes use. */
export function usedImages(notes: AnkiNote[]): number[] {
  const out = new Set<number>();
  for (const n of notes) for (const m of `${n.front}\n${n.back}\n${n.extra}`.matchAll(REF)) out.add(Number(m[1]));
  return [...out];
}

/** Points image references at their uploaded copies; ones without a copy are removed. */
export function linkImages(text: string, hashes: Map<number, string>): string {
  return text
    .replace(REF, (_, i) => {
      const h = hashes.get(Number(i));
      return h ? mediaMarkup(h) : "";
    })
    .trim();
}

function sniff(b: Uint8Array): string {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 12) === "ftypavif") return "image/avif";
  if (/<svg\b/i.test(new TextDecoder().decode(b.subarray(0, 2000)))) return "image/svg+xml";
  return "";
}

async function hashOf(b: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>));
  return [...d.subarray(0, 16)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const toBlob = (c: HTMLCanvasElement, type: string) => new Promise<Blob | null>((r) => c.toBlob(r, type, 0.85));

/** The image to upload, or null if the browser can't read it (or it stays too big). */
async function shrink(bytes: Uint8Array): Promise<Blob | null> {
  const type = sniff(bytes);
  const original = new Blob([bytes as Uint8Array<ArrayBuffer>], { type });
  const usable = MEDIA_TYPES.includes(type) && original.size <= MEDIA_MAX ? original : null;
  // Re-encoding would flatten an SVG and freeze an animated GIF.
  if (usable && (original.size <= SMALL || type === "image/svg+xml" || type === "image/gif")) return usable;
  try {
    const bmp = await createImageBitmap(original);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    let out = await toBlob(canvas, "image/webp");
    // Safari can't write WebP and quietly hands back a PNG.
    if (out?.type !== "image/webp") out = await toBlob(canvas, "image/jpeg");
    if (out && out.size <= MEDIA_MAX && (!usable || out.size < usable.size)) return out;
  } catch {}
  return usable;
}

/** fetch with retries; signs in again when the login has run out. */
export async function send(path: string, init: RequestInit, failed = "Couldn't upload the images. Check your connection and try again."): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(path, init).catch(() => null);
    if (res?.ok) return res;
    if (res?.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
      throw new Error("Please sign in again.");
    }
    if (attempt >= 2 || (res && res.status < 500 && res.status !== 429)) {
      const data = await res?.json().catch(() => null);
      throw new Error(data?.error ?? failed);
    }
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
}

/** Uploads one picture (a screenshot, say) and returns its stored hash. */
export async function uploadImage(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = await hashOf(bytes);
  const blob = await shrink(bytes);
  if (!blob) throw new Error("That picture couldn't be read. Try a PNG or JPEG.");
  await send(`/api/media/${hash}`, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob });
  return hash;
}

/** Uploads the package's images; returns image index → stored hash (unreadable images are left out). */
export async function uploadImages(file: Uint8Array, images: AnkiImage[], indexes: number[], onProgress: (done: number) => void): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  for (let i = 0; i < indexes.length; i += BATCH) {
    const batch = indexes.slice(i, i + BATCH);
    const data = readAnkiImages(file, batch.map((n) => images[n]));
    const found: { index: number; hash: string; bytes: Uint8Array }[] = [];
    for (const index of batch) {
      const bytes = data.get(images[index].entry);
      if (bytes?.length) found.push({ index, hash: await hashOf(bytes), bytes });
    }
    if (found.length) {
      const res = await send("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hashes: [...new Set(found.map((f) => f.hash))] }),
      });
      const missing = new Set(((await res.json()) as { missing: string[] }).missing);
      const unreadable = new Set<string>();
      const queue = [...missing].map((h) => found.find((f) => f.hash === h)!);
      await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
          for (let f = queue.shift(); f; f = queue.shift()) {
            const blob = await shrink(f.bytes);
            if (blob) await send(`/api/media/${f.hash}`, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob });
            else unreadable.add(f.hash);
          }
        })
      );
      for (const f of found) if (!unreadable.has(f.hash)) out.set(f.index, f.hash);
    }
    onProgress(Math.min(indexes.length, i + BATCH));
  }
  return out;
}
