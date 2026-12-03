import { all } from "./db";
import { minutesByDay } from "./queries";
import type { Targets } from "./settings";
import { addDays } from "./time";

// What got done each day, measured against the daily targets in Settings:
// study minutes (the timer), cards reviewed, questions answered (logged sets
// plus the question bank) and CARS passages.

export type DayProgress = { date: string; minutes: number; cards: number; questions: number; cars: number };

export async function progressByDay(from: string, to: string): Promise<DayProgress[]> {
  const [mins, cards, sets, bank, cars] = await Promise.all([
    minutesByDay(from, to),
    all<{ d: string; n: number }>("SELECT local_date AS d, COUNT(*) AS n FROM reviews WHERE local_date BETWEEN ? AND ? GROUP BY local_date", [from, to]),
    all<{ d: string; n: number }>("SELECT date AS d, SUM(total) AS n FROM practice_sets WHERE date BETWEEN ? AND ? GROUP BY date", [from, to]),
    all<{ d: string; n: number }>("SELECT local_date AS d, COUNT(*) AS n FROM question_attempts WHERE local_date BETWEEN ? AND ? GROUP BY local_date", [from, to]),
    all<{ d: string; n: number }>("SELECT date AS d, COUNT(*) AS n FROM cars_passages WHERE date BETWEEN ? AND ? GROUP BY date", [from, to]),
  ]);
  const map = (rows: { d: string; n: number }[]) => new Map(rows.map((r) => [r.d, Number(r.n)]));
  const [c, s, b, p] = [map(cards), map(sets), map(bank), map(cars)];
  const out: DayProgress[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const m = Object.values(mins.get(d) ?? {}).reduce((a, x) => a + x, 0);
    out.push({ date: d, minutes: m, cards: c.get(d) ?? 0, questions: (s.get(d) ?? 0) + (b.get(d) ?? 0), cars: p.get(d) ?? 0 });
  }
  return out;
}

export const TARGET_KEYS = [
  { id: "minutes", label: "Study time" },
  { id: "cards", label: "Cards" },
  { id: "questions", label: "Questions" },
  { id: "cars", label: "CARS passages" },
] as const;

/** Share of the day's (non-zero) targets that were met, 0–1; null when no targets are set. */
export function dayScore(p: DayProgress, t: Targets): number | null {
  const set = TARGET_KEYS.filter((k) => t[k.id] > 0);
  if (!set.length) return null;
  return set.filter((k) => p[k.id] >= t[k.id]).length / set.length;
}
