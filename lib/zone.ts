import { addDays } from "./time";

// Moving schedule blocks between time zones. A block is a date plus minutes
// after local midnight, so its real moment depends on the zone. Client-safe.

const formats = new Map<string, Intl.DateTimeFormat>();
/** The local clock at an instant, written as if it were UTC (ms). Throws on an unknown zone. */
function wall(instant: number, zone: string): number {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    formats.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(instant).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}

export function validZone(zone: string): boolean {
  try {
    wall(0, zone);
    return !!zone;
  } catch {
    return false;
  }
}

/** The same moment on another zone's clock. Each date uses its own offset, so daylight saving is right. */
export function moveZone(date: string, startMin: number, from: string, to: string): { date: string; start_min: number } {
  const local = Date.parse(`${date}T00:00:00Z`) + startMin * 60_000;
  let at = local;
  // The second pass settles times near a clock change.
  for (let i = 0; i < 2; i++) at = local - (wall(at, from) - at);
  const there = new Date(wall(at, to));
  return { date: there.toISOString().slice(0, 10), start_min: there.getUTCHours() * 60 + there.getUTCMinutes() };
}

/** Whether two zones read the same all year from `date` (e.g. New York and Detroit). */
export function sameClock(a: string, b: string, date: string): boolean {
  return [0, 90, 180, 270].every((n) => {
    const d = addDays(date, n);
    const m = moveZone(d, 720, a, b);
    return m.date === d && m.start_min === 720;
  });
}

/** "Pacific Time" / "Japan Time". */
export function zoneName(zone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" }).formatToParts(0).find((p) => p.type === "timeZoneName")?.value ?? zone;
  } catch {
    return zone;
  }
}

/** Which blocks a move covers: unfinished, timed, from `today` on; never the exam itself, whose time is the test centre's. */
export const MOVES = ["all", "work", "none"] as const;
export type Move = (typeof MOVES)[number];
export function moves(t: { date: string; start_min: number | null; kind: string; done: number }, today: string, which: Move): boolean {
  return which !== "none" && t.start_min != null && !t.done && t.date >= today && t.kind !== "exam" && (which === "all" || t.kind === "work");
}
