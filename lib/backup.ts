// "Download a backup" (Settings): every table of your study data, saved as one
// file. The browser fetches each table a page at a time and puts the file
// together itself, so a big flashcard collection doesn't hit the host's
// response-size limit. Pictures go in the same .zip (lib/backup-file.ts). Your
// login and the push-notification keys are left out. Tables are listed parents
// first, the order a restore fills them in.

export const BACKUP_TABLES = [
  "settings",
  "tasks",
  "block_templates",
  "uploads",
  "decks",
  "cards",
  "reviews",
  "sessions",
  "practice_sets",
  "questions",
  "question_attempts",
  "cars_passages",
  "exams",
  "aamc_materials",
  "mistakes",
  "topic_ratings",
  "checkins",
  "books",
  "chapters",
  "book_sections",
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Rows per request: small enough that a page of long cards or passages stays well under a few MB. */
export const BACKUP_PAGE = 500;

export const BACKUP_FORMAT = "mcat-study-backup";
/** 1: a .json without pictures. 2: a .zip. */
export const BACKUP_VERSION = 2;
export const RESTORE_WORD = "restore";
