// "Rest days & taper": the test-day logistics checklist (ticks are stored in
// settings.logistics_done) and the taper factors the planner uses.

export const LOGISTICS = [
  { id: "confirm", label: "Confirm your test date, start time and center in the AAMC registration system (note the reschedule deadlines)" },
  { id: "id", label: "Check your ID: government-issued, photo and signature, not expired, name exactly matches your registration" },
  { id: "route", label: "Plan the route and parking; do a practice trip at the same time of day if you can" },
  { id: "lastfl", label: "Take your last full-length about a week out; only light review after it" },
  { id: "sleep", label: "Shift your sleep so you wake at test-day time (start about a week out)" },
  { id: "food", label: "Plan test-day meals, snacks, water and caffeine the way you've done them on practice tests" },
  { id: "breaks", label: "Know the breaks: optional 10 min after C/P, 30 min after CARS, 10 min after B/B" },
  { id: "pack", label: "Pack the night before: ID, snacks, drinks, layers, any medication. Personal items go in a locker" },
  { id: "arrive", label: "Arrive at least 30 minutes early" },
  { id: "dayoff", label: "Plan something relaxing for the day before, and something fun for after" },
] as const;

/** Share of normal study time kept on a day this many days before the exam (1 = no taper). */
export function taperFactor(daysToExam: number): number {
  if (daysToExam <= 2) return 0.4;
  if (daysToExam <= 4) return 0.6;
  if (daysToExam <= 7) return 0.8;
  return 1;
}

/** How long before the exam the last full-length may fall when tapering. */
export const LAST_FL_DAYS = 7;
