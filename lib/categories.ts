// What a schedule block is for (client-safe). Each block belongs to one
// category, the four MCAT sections or General, and is named after it
// ("CARS block") unless you give it your own title. General blocks pick a kind
// (Flashcards, Full-length, …). The stored fields stay `section` and `kind`.

import type { TaskKind } from "./planner";
import { SECTIONS, GENERAL_COLOR } from "./sections";

export const CATEGORIES = [...SECTIONS.map((s) => ({ id: s.id as string, label: s.short as string, color: s.color })), { id: "", label: "General", color: GENERAL_COLOR }];

/** The kinds a General block can be, in the order they're offered. */
export const GENERAL_KINDS: { kind: TaskKind; label: string }[] = [
  { kind: "cards", label: "Flashcards" },
  { kind: "full_length", label: "Full-length" },
  { kind: "review", label: "Full-length review" },
  { kind: "rest", label: "Break" },
  { kind: "work", label: "Work" },
  { kind: "custom", label: "Other" },
];

/** The kinds a science-section block can be. CARS blocks are always "cars". */
export const SCIENCE_KINDS: { kind: TaskKind; label: string }[] = [
  { kind: "content", label: "Content review" },
  { kind: "practice", label: "Practice questions" },
  { kind: "weak", label: "Weak-topic review" },
  { kind: "custom", label: "Other" },
];

/** The kind to keep (or switch to) when a block moves to another category. */
export function kindFor(section: string, kind: string): string {
  if (section === "cars") return "cars";
  // "Other" is a General kind first, so a block moving into a section becomes content review.
  if (section) return kind !== "custom" && SCIENCE_KINDS.some((k) => k.kind === kind) ? kind : "content";
  return GENERAL_KINDS.some((k) => k.kind === kind) || kind === "exam" ? kind : "custom";
}

/** The name a block gets when you leave its title empty. */
export function defaultTitle(section: string, kind: string): string {
  const s = SECTIONS.find((x) => x.id === section);
  if (s) return `${s.short} block`;
  if (kind === "exam") return "Test day";
  const g = GENERAL_KINDS.find((k) => k.kind === kind);
  return !g || g.kind === "custom" ? "General block" : g.label;
}
