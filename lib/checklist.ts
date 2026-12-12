// Checklists inside a schedule block's notes (client-safe).
//
// Any line that starts with "- " (or "* ") is a checklist item; ticking it on
// Today rewrites that line as "- [x] …", so the state lives in the notes text
// and the Schedule's notes box stays the one place to edit them. Other lines
// are shown as plain notes.

export type NoteLine = { kind: "text"; text: string } | { kind: "item"; text: string; done: boolean; line: number };

const ITEM = /^(\s*)[-*]\s+(?:\[([ xX])\]\s*)?(.*)$/;

export function parseNotes(notes: string): NoteLine[] {
  return notes.split("\n").flatMap((raw, line): NoteLine[] => {
    const m = raw.match(ITEM);
    if (m && m[3].trim()) return [{ kind: "item", text: m[3].trim(), done: (m[2] ?? " ").toLowerCase() === "x", line }];
    return raw.trim() ? [{ kind: "text", text: raw.trim() }] : [];
  });
}

/** The notes with one item ticked or unticked. */
export function setItem(notes: string, line: number, done: boolean): string {
  const lines = notes.split("\n");
  const m = lines[line]?.match(ITEM);
  if (!m) return notes;
  lines[line] = `${m[1]}- ${done ? "[x] " : ""}${m[3].trim()}`;
  return lines.join("\n");
}

export function itemCounts(notes: string): { done: number; total: number } {
  const items = parseNotes(notes).filter((l) => l.kind === "item");
  return { done: items.filter((l) => l.kind === "item" && l.done).length, total: items.length };
}

export type Todo = { text: string; done: boolean };

/** Notes split into the to-do list and the plain note (every other line). */
export function splitNotes(notes: string): { todos: Todo[]; note: string } {
  const todos: Todo[] = [];
  const note: string[] = [];
  for (const l of parseNotes(notes)) {
    if (l.kind === "item") todos.push({ text: l.text, done: l.done });
    else note.push(l.text);
  }
  return { todos, note: note.join("\n") };
}

/** Back to the stored form: the note first, then one "- " line per to-do. Empty to-dos are dropped. */
export function joinNotes(todos: Todo[], note: string): string {
  const items = todos.filter((t) => t.text.trim()).map((t) => `- ${t.done ? "[x] " : ""}${t.text.trim()}`);
  return [note.trim(), ...items].filter(Boolean).join("\n");
}
