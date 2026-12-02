import { AAMC_KINDS } from "./aamc";
import { topic } from "./outline";
import { bad, DATE, int, str } from "./route";
import { SECTION_IDS } from "./sections";

const section = (b: Record<string, unknown>, topicSection?: string) =>
  SECTION_IDS.includes(str(b.section)) ? str(b.section) : topicSection ?? "";

/** A logged practice set (questions done outside the app). */
export function practiceSetFields(b: Record<string, unknown>) {
  const date = str(b.date);
  if (!DATE.test(date)) throw bad("A date is required");
  const total = int(b.total);
  const correct = int(b.correct);
  if (total == null || total < 1 || total > 1000) throw bad("How many questions? (1–1000)");
  if (correct == null || correct < 0 || correct > total) throw bad("Correct has to be between 0 and the number of questions");
  const t = topic(str(b.topic_id));
  const minutes = int(b.minutes);
  return {
    date,
    source: str(b.source),
    section: section(b, t?.section),
    topic_id: t?.id ?? null,
    total,
    correct,
    minutes: minutes != null && minutes > 0 ? Math.min(minutes, 24 * 60) : null,
    notes: str(b.notes),
  };
}

export const DISCIPLINES = ["humanities", "social_sciences"] as const;

/** One CARS passage. */
export function carsFields(b: Record<string, unknown>) {
  const date = str(b.date);
  if (!DATE.test(date)) throw bad("A date is required");
  const questions = int(b.questions);
  const correct = int(b.correct);
  if (questions == null || questions < 1 || questions > 20) throw bad("Questions has to be 1–20");
  if (correct == null || correct < 0 || correct > questions) throw bad("Correct has to be between 0 and the number of questions");
  // Time comes in as minutes and seconds, or as seconds.
  const seconds = b.seconds != null ? int(b.seconds, 0)! : (int(b.min, 0)! * 60 + int(b.sec, 0)!);
  return {
    date,
    source: str(b.source),
    title: str(b.title),
    discipline: (DISCIPLINES as readonly string[]).includes(str(b.discipline)) ? str(b.discipline) : "humanities",
    questions,
    correct,
    seconds: Math.max(0, Math.min(seconds, 3 * 3600)),
    notes: str(b.notes),
  };
}

export function aamcFields(b: Record<string, unknown>) {
  const name = str(b.name);
  if (!name) throw bad("A name is required");
  const done = b.done ? 1 : 0;
  const doneDate = str(b.done_date);
  return {
    name,
    kind: (AAMC_KINDS as readonly string[]).includes(str(b.kind)) ? str(b.kind) : "other",
    section: section(b),
    done,
    done_date: done ? (DATE.test(doneDate) ? doneDate : null) : null,
    notes: str(b.notes),
  };
}

export type QuestionInput = {
  source: string;
  source_url: string;
  section: string;
  topic_id: string | null;
  passage: string;
  stem: string;
  choices: string[];
  answer: number | null;
  explanation: string;
  tags: string;
};

/** A question for the bank. Choices are optional (free-response) but the answer must point at one when there are any. */
export function questionFields(b: Record<string, unknown>): QuestionInput {
  const stem = str(b.stem);
  if (!stem) throw bad("Every question needs the question text");
  const choices = Array.isArray(b.choices) ? b.choices.map((c) => str(c)).filter(Boolean).slice(0, 10) : [];
  let answer = int(b.answer);
  if (answer != null && (answer < 0 || answer >= choices.length)) answer = null;
  const t = topic(str(b.topic_id));
  const url = str(b.source_url);
  return {
    source: str(b.source).slice(0, 200),
    source_url: /^https?:\/\//i.test(url) ? url.slice(0, 1000) : "",
    section: section(b, t?.section),
    topic_id: t?.id ?? null,
    passage: str(b.passage).slice(0, 20000),
    stem: stem.slice(0, 5000),
    choices,
    answer,
    explanation: str(b.explanation).slice(0, 10000),
    tags: str(b.tags).slice(0, 200),
  };
}

export const QUESTION_COLS = "source, source_url, section, topic_id, passage, stem, choices, answer, explanation, tags";

export function questionArgs(q: QuestionInput) {
  return [q.source, q.source_url, q.section, q.topic_id, q.passage, q.stem, JSON.stringify(q.choices), q.answer, q.explanation, q.tags];
}
