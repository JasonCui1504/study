import { GENERAL_COLOR, sectionColor } from "./sections";

// Schedule building blocks (client-safe). The built-in ones follow common MCAT
// study advice: content review in 60–90 min blocks, timed passage practice,
// CARS most days, daily flashcards, full-lengths with a long review after, and
// real rest. WORK (and rest/exam) blocks sit on the calendar but aren't study time.

export type BlockTemplate = {
  key: string; // "b:…" built in, "c:<id>" custom
  name: string;
  kind: string;
  section: string;
  duration_min: number;
  notes: string;
  group: string;
  custom?: number;
  /** A built-in block you changed (`custom` is the id of your saved version). */
  edited?: boolean;
};

const b = (key: string, group: string, name: string, kind: string, section: string, duration_min: number, notes: string): BlockTemplate => ({
  key: `b:${key}`,
  group,
  name,
  kind,
  section,
  duration_min,
  notes,
});

export const BUILTIN_BLOCKS: BlockTemplate[] = [
  b("content-bb", "Content review", "Content review: B/B", "content", "bb", 90, "One topic: read or watch, make cards for what's new, then rate your confidence in Outline."),
  b("content-cp", "Content review", "Content review: C/P", "content", "cp", 90, "One topic: read or watch, work the example problems, make cards for equations and concepts."),
  b("content-ps", "Content review", "Content review: P/S", "content", "ps", 60, "One topic: read or watch, make cards for terms and theories."),
  b("practice-bb", "Practice", "Practice passages: B/B", "practice", "bb", 60, "Timed passages (~9 min each), then review every question. Log the set and the misses."),
  b("practice-cp", "Practice", "Practice passages: C/P", "practice", "cp", 60, "Timed passages (~9 min each), then review every question. Log the set and the misses."),
  b("practice-ps", "Practice", "Practice passages: P/S", "practice", "ps", 60, "Timed passages (~9 min each), then review every question. Log the set and the misses."),
  b("qbank", "Practice", "Question bank block (UWorld)", "practice", "", 75, "A timed, mixed block, then a full review. Log the set and every miss in Mistakes."),
  b("section-bank", "Practice", "AAMC section bank / Q-pack set", "practice", "", 90, "Official questions: timed, then a careful review. Tick it off the AAMC checklist."),
  b("cars", "CARS", "CARS: 3 timed passages + review", "cars", "cars", 45, "~10 min per passage, then work out why each wrong answer is wrong. Log each passage."),
  b("cards", "Memory", "Flashcard reviews", "cards", "", 45, "Clear today's due cards before adding new ones."),
  b("weak", "Memory", "Weak-topic review", "weak", "", 45, "Re-read your notes and mistakes on your weakest topic, then do a few questions on it."),
  b("mistakes", "Memory", "Mistake log review", "review", "", 30, "Re-quiz old mistakes and turn the takeaways into cards."),
  b("fl", "Full-lengths", "Full-length exam", "full_length", "", 450, "Test-day conditions: 95 / 90 / 95 / 95 min with the real breaks. Log the scores in Exams."),
  b("fl-review", "Full-lengths", "Full-length review", "review", "", 240, "Go through every missed or guessed question. Log each in Mistakes, linked to the exam."),
  b("work", "Life", "WORK", "work", "", 480, "Not available for studying."),
  b("break", "Life", "Break", "rest", "", 30, "Step away: walk, eat, no screens."),
  b("exercise", "Life", "Exercise", "rest", "", 45, "Not study time, but it helps you study."),
  b("rest-day", "Life", "Rest day", "rest", "", 60, "A day off. Rest is part of the plan."),
];

export const BLOCK_GROUPS = ["Content review", "Practice", "CARS", "Memory", "Full-lengths", "Life", "Your blocks"];

const KIND_COLORS: Record<string, string> = { work: "#6b7280", rest: "#4f7d6b", full_length: GENERAL_COLOR, cards: GENERAL_COLOR, exam: GENERAL_COLOR };

/** The colour a block is drawn in: its section's colour, or its type's for WORK, rest and general blocks. */
export function blockColor(t: { kind: string; section: string }): string {
  if (t.kind === "work" || t.kind === "rest") return KIND_COLORS[t.kind];
  if (t.section) return sectionColor(t.section);
  return KIND_COLORS[t.kind] ?? GENERAL_COLOR;
}

/** Background for a block: WORK is striped so it reads as "busy, not study". */
export function blockBackground(t: { kind: string; section: string }, alpha = "40"): string {
  const c = blockColor(t);
  return t.kind === "work" ? `repeating-linear-gradient(135deg, ${c}55 0 6px, ${c}22 6px 12px)` : `${c}${alpha}`;
}
