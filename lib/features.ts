// Every part of the app that can be switched on or off in Settings → Features.
// Client-safe (no database imports). Everything is on by default; turning a
// feature off hides it from the menu, the dashboard and the ⌘K palette, and its
// pages send you to Settings. Turning it off never deletes any data.

export const FEATURES = [
  // Sprint tools
  { id: "today", group: "Sprint", label: "Today command center", desc: "One page that walks you through the day in order, with a big Start button for what's next." },
  { id: "targets", group: "Sprint", label: "Daily targets & scorecard", desc: "Daily goals for hours, cards, questions and CARS passages, and a grid of the days you hit them." },
  { id: "focus", group: "Sprint", label: "Focus timer", desc: "Focus/break cycles inside the study timer, with a chime and a notification at each switch." },
  { id: "capture", group: "Sprint", label: "Quick capture (⌘K)", desc: "Press ⌘K / Ctrl+K (or the + button) to jump anywhere or log a set, passage, mistake or card." },
  { id: "projection", group: "Sprint", label: "Score projection", desc: "A projected score range from your full-lengths, and where the most points are." },
  { id: "requiz", group: "Sprint", label: "Mistake re-quiz", desc: "Logged mistakes come back as questions on a spaced schedule." },
  { id: "reference", group: "Sprint", label: "Reference sheets", desc: "Searchable high-yield equations, amino acids, hormones, psych/soc terms and lab techniques." },
  { id: "notes", group: "Sprint", label: "Topic notes", desc: "Your own notes on each outline topic, with its cards, mistakes and questions on one page." },
  { id: "resources", group: "Sprint", label: "Resources hub", desc: "Links to UWorld, AAMC, Khan Academy and the rest, on the dashboard and in ⌘K." },
  { id: "checkin", group: "Sprint", label: "Daily check-in", desc: "Sleep, energy, stress and one thing to fix tomorrow, with a burnout warning." },
  { id: "taper", group: "Sprint", label: "Rest days & taper", desc: "The planner adds a weekly light day and tapers the final week; a test-day logistics checklist." },
  // The original features
  { id: "timer", group: "Core", label: "Study timer", desc: "The “I'm starting to study” timer in the header and on the dashboard." },
  { id: "flashcards", group: "Core", label: "Flashcards", desc: "Spaced-repetition review and decks." },
  { id: "phone", group: "Core", label: "Phone view (/m)", desc: "The phone-sized flashcard review screen." },
  { id: "practice", group: "Core", label: "Question log", desc: "Log question sets done anywhere (UWorld, AAMC packs, books)." },
  { id: "qbank", group: "Core", label: "Question bank", desc: "Import questions from online and practise them in the app." },
  { id: "cars", group: "Core", label: "CARS log", desc: "Per-passage CARS timing and accuracy." },
  { id: "weak", group: "Core", label: "Weak areas", desc: "Every outline topic scored by how weak it is." },
  { id: "schedule", group: "Core", label: "Schedule", desc: "The generated study plan, calendar views and .ics feed." },
  { id: "books", group: "Core", label: "Books", desc: "Review-book chapter and section progress." },
  { id: "outline", group: "Core", label: "Outline", desc: "The AAMC content outline with confidence ratings." },
  { id: "exams", group: "Core", label: "Exams", desc: "Full-length and section-bank scores." },
  { id: "aamc", group: "Core", label: "AAMC checklist", desc: "Which official AAMC materials you've used." },
  { id: "mistakes", group: "Core", label: "Mistake log", desc: "Mistakes by reason, topic and exam." },
  { id: "stats", group: "Core", label: "Stats", desc: "Heatmaps, weekly hours, review counts and the session log." },
] as const;

export type FeatureId = (typeof FEATURES)[number]["id"];
export type Features = Record<FeatureId, boolean>;

export const DEFAULT_FEATURES = Object.fromEntries(FEATURES.map((f) => [f.id, true])) as Features;

export function cleanFeatures(v: unknown): Features {
  const src = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(FEATURES.map((f) => [f.id, typeof src[f.id] === "boolean" ? src[f.id] : true])) as Features;
}

export function featureLabel(id: string): string {
  return FEATURES.find((f) => f.id === id)?.label ?? id;
}
