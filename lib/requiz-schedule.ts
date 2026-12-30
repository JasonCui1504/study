import { addDays } from "./time";

// Mistake re-quiz schedule (client-safe; the queries are in lib/requiz.ts).
// Each logged mistake with a question comes back the day after it's logged,
// then after 3, 7, 14 and 30 more days while you keep getting it right.
// Missing it starts the ladder again. After five right in a row it retires.

export const INTERVALS = [1, 3, 7, 14, 30];
export const RETIRED = INTERVALS.length;

export type QuizItem = {
  id: number;
  date: string;
  source: string;
  section: string;
  topic_id: string | null;
  reason: string;
  question: string;
  images: string;
  takeaway: string;
  quiz_step: number;
  stem: string | null;
  passage: string | null;
  choices: string | null;
  answer: number | null;
  explanation: string | null;
};

/** The next step and due date after an answer. */
export function nextQuiz(step: number, correct: boolean, today: string): { step: number; due: string } {
  if (!correct) return { step: 0, due: addDays(today, 1) };
  const next = step + 1;
  return { step: next, due: addDays(today, INTERVALS[Math.min(next, INTERVALS.length - 1)]) };
}
