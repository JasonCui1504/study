import { all } from "./db";
import { addDays } from "./time";

export type Checkin = { date: string; sleep: number | null; energy: number | null; stress: number | null; win: string; fix: string };

export function checkinsBetween(from: string, to: string): Promise<Checkin[]> {
  return all<Checkin>("SELECT date, sleep, energy, stress, win, fix FROM checkins WHERE date BETWEEN ? AND ? ORDER BY date", [from, to]);
}

/**
 * A plain-language burnout warning from the last three check-ins, or null.
 * Short sleep, low energy or high stress over several days is the signal to take a lighter day.
 */
export function burnoutWarning(rows: Checkin[], today: string): string | null {
  const recent = rows.filter((r) => r.date >= addDays(today, -2) && r.date <= today);
  if (recent.length < 2) return null;
  const avg = (k: "sleep" | "energy" | "stress") => {
    const v = recent.map((r) => r[k]).filter((x): x is number => x != null).map(Number);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const why: string[] = [];
  const sleep = avg("sleep");
  const energy = avg("energy");
  const stress = avg("stress");
  if (sleep != null && sleep < 6.5) why.push(`averaging ${sleep.toFixed(1)} h of sleep`);
  if (energy != null && energy <= 2) why.push("energy has been low");
  if (stress != null && stress >= 4) why.push("stress has been high");
  if (!why.length) return null;
  return `Over your last ${recent.length} check-ins you've been ${why.join(", ")}. Consider a lighter day: cards, a short review and an early night. Rest is part of the plan.`;
}
