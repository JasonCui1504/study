// "Start fresh" (Settings): clears whole areas of your data so you can enter
// your own. The starter decks, Princeton Review books and AAMC checklist are
// only seeded once, so they don't come back after a reset. Your login is never touched.

export const RESET_PARTS = [
  { id: "plan", label: "Schedule", desc: "Every block on the calendar, including WORK blocks", sql: ["DELETE FROM tasks"] },
  { id: "blocks", label: "Custom schedule blocks", desc: "Blocks you created, and your edits to the built-in ones", sql: ["DELETE FROM block_templates"] },
  { id: "cards", label: "Flashcards", desc: "All decks, cards and review history, including the starter decks", sql: ["DELETE FROM reviews", "DELETE FROM cards", "DELETE FROM decks", "DELETE FROM uploads"] },
  { id: "sessions", label: "Study time", desc: "The timer's session log (heatmap, hours, streak)", sql: ["DELETE FROM sessions"] },
  { id: "practice", label: "Practice", desc: "Question log, question bank and CARS log", sql: ["DELETE FROM question_attempts", "DELETE FROM questions", "DELETE FROM practice_sets", "DELETE FROM cars_passages"] },
  { id: "exams", label: "Exams & AAMC checklist", desc: "Logged scores and the AAMC materials list", sql: ["DELETE FROM exams", "DELETE FROM aamc_materials"] },
  { id: "mistakes", label: "Mistakes", desc: "The mistake log and re-quiz schedule", sql: ["DELETE FROM mistakes"] },
  { id: "books", label: "Books", desc: "All books, chapters and sections (including the Princeton Review set)", sql: ["DELETE FROM book_sections", "DELETE FROM chapters", "DELETE FROM books"] },
  { id: "outline", label: "Outline & topic notes", desc: "Confidence ratings, reviewed ticks and notes", sql: ["DELETE FROM topic_ratings"] },
  { id: "checkins", label: "Check-ins", desc: "Daily check-ins", sql: ["DELETE FROM checkins"] },
  {
    id: "settings",
    label: "Settings",
    desc: "Exam date, hours, targets, links and feature switches back to defaults",
    // Underscore keys are the "already seeded" markers; time zone follows the browser anyway.
    sql: ["DELETE FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\' AND key != 'time_zone'"],
  },
] as const;

export type ResetPart = (typeof RESET_PARTS)[number]["id"];
export const RESET_WORD = "clear";
