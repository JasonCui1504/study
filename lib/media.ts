// Stored pictures: card images from Anki, screenshots, question figures. Each is stored once in the `media` table under
// a hash of the original file, and text points at it with ![](/api/media/<hash>).
// Client-safe: shared by the importer and the API.

export const MEDIA_HASH = /^[0-9a-f]{32}$/;
export const MEDIA_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/svg+xml"];
/** Largest image stored, after shrinking. Under Vercel's 4.5 MB request limit. */
export const MEDIA_MAX = 3 * 1024 * 1024;

export const mediaMarkup = (hash: string) => `![](/api/media/${hash})`;

/** Hashes of the stored images a text uses. */
export function mediaHashes(text: string): string[] {
  return [...text.matchAll(/\/api\/media\/([0-9a-f]{32})/g)].map((m) => m[1]);
}
