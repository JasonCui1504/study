import { addCards, type NewCard } from "../../../../lib/card-store";
import { fromHtml } from "../../../../lib/anki-html";
import { uploadNamed } from "../../../../lib/decks";
import { parseDelimited } from "../../../../lib/delimited";
import { bad, body, id, route, str } from "../../../../lib/route";

// Imports pasted or uploaded text: CSV/TSV with front, back[, tags] columns,
// or an Anki "Notes in Plain Text" export (tab-separated, # header lines,
// HTML fields). Cloze notes ({{c1::…}}) are detected automatically.

export const POST = route(async (request) => {
  const b = await body(request);
  const deckId = id(b.deck_id);
  const text = typeof b.text === "string" ? b.text : "";
  if (!text.trim()) throw bad("Nothing to import");
  if (text.length > 5_000_000) throw bad("That file is too big (5 MB max)");
  const lines = text.split(/\r?\n/);
  const header = lines.filter((l) => l.startsWith("#"));
  const content = lines.filter((l) => !l.startsWith("#")).join("\n");
  const sepHeader = header.find((l) => /^#separator:/i.test(l))?.split(":")[1]?.trim().toLowerCase();
  const delim =
    sepHeader === "tab" ? "\t" : sepHeader === "comma" ? "," : sepHeader === "semicolon" ? ";" : content.includes("\t") ? "\t" : ",";
  const html = header.some((l) => /^#html:true/i.test(l)) || /<(br|div|b|i|span)\b/i.test(content);
  const tagsColumn = Number(header.find((l) => /^#tags column:/i.test(l))?.split(":")[1]) || 0;
  const clean = (s: string) => (html ? fromHtml(s) : s.trim());

  let rows = parseDelimited(content, delim).filter((r) => r.some((f) => f.trim()));
  if (b.skip_header && rows.length) rows = rows.slice(1);
  const notes: NewCard[] = rows.map((r) => ({
    front: clean(r[0] ?? ""),
    back: clean(r[1] ?? ""),
    tags: tagsColumn ? (r[tagsColumn - 1] ?? "").trim() : r.length > 2 ? (r[2] ?? "").trim() : "",
    extra: "",
    topic_id: str(b.topic_id) || null,
  }));
  const ids = await addCards(deckId, notes, str(b.file) ? await uploadNamed(str(b.file).slice(0, 200)) : null);
  return { imported: notes.filter((n) => n.front).length, cards: ids.length };
});
