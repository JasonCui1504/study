// One fact per card, without markup: type a sentence and pick the words to hide,
// or write a short question and answer. Client-safe.

export type Fact = { mode: "blank" | "qa"; text: string; /** Positions of hidden words. */ hidden: number[]; answer: string };

export const emptyFact: Fact = { mode: "blank", text: "", hidden: [], answer: "" };
/** Above this, a fact is probably two. */
export const LONG_FACT = 160;

export const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Keeps the same words hidden while the sentence is edited around them. */
export function editText(f: Fact, text: string): Fact {
  const a = words(f.text);
  const b = words(text);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  // One changed word in the same place is the same word, still being typed.
  const sameLength = a.length === b.length;
  const hidden = f.hidden
    .filter((i) => i < start || i >= a.length - end || sameLength)
    .map((i) => (i >= a.length - end && i >= start ? i + b.length - a.length : i));
  return { ...f, text, hidden };
}

/** The card's front and back, or null while something is missing. Hidden words all go in one card. */
export function factCard(f: Fact): { front: string; back: string } | null {
  if (f.mode === "qa") return f.text.trim() && f.answer.trim() ? { front: f.text.trim(), back: f.answer.trim() } : null;
  if (/\{\{c\d+::/.test(f.text)) return { front: f.text.trim(), back: "" }; // written as a cloze already
  if (!f.hidden.length) return null;
  const out: string[] = [];
  const w = words(f.text);
  for (let i = 0; i < w.length; i++) {
    if (!f.hidden.includes(i)) {
      out.push(w[i]);
      continue;
    }
    const run = [w[i]];
    while (f.hidden.includes(i + 1) && i + 1 < w.length) run.push(w[++i]);
    // Leave the sentence's punctuation outside the blank.
    const [, answer, tail] = /^(.*?)([.,;:!?]*)$/.exec(run.join(" "))!;
    out.push(answer ? `{{c1::${answer}}}${tail}` : tail);
  }
  return { front: out.join(" "), back: "" };
}
