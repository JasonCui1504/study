import { all, run } from "./db";
import { localDate } from "./time";
import { sameClock } from "./zone";
import { cleanFeatures, DEFAULT_FEATURES, type Features } from "./features";

export type Settings = {
  exam_date: string | null;
  plan_start: string | null;
  /** Study hours available per weekday, Sunday first. */
  hours: number[];
  /** Specific dates with no studying. */
  days_off: string[];
  /** When study blocks start each day, in minutes after midnight. */
  day_start_min: number;
  new_per_day: number;
  max_reviews: number;
  retention: number;
  /** Follows the browser (Header). */
  time_zone: string;
  /** The zone upcoming blocks were made in, while that differs from time_zone and you haven't said what to do about it; else "". */
  schedule_zone: string;
  /** Which parts of the app are switched on (lib/features.ts). */
  features: Features;
  /** Daily sprint targets (0 = no target for that one). */
  targets: Targets;
  /** Focus-timer cycle, in minutes. */
  focus: { work: number; rest: number };
  /** Bookmarks for the resources hub and the ⌘K palette. */
  links: { label: string; url: string }[];
  /** Weekday (0 = Sunday) the planner keeps light when "Rest days & taper" is on; -1 = none. */
  light_day: number;
  /** Ids of test-day logistics items already ticked off (lib/taper.ts). */
  logistics_done: string[];
  /** Phone notifications (lib/push.ts). Times are minutes after midnight. */
  notify: Notify;
};

export type Notify = {
  /** A heads-up before each scheduled study block. */
  blocks: boolean;
  /** How many minutes before a block starts. */
  lead_min: number;
  morning: boolean;
  morning_min: number;
  /** Evening reminder, only if today's check-in isn't done. */
  checkin: boolean;
  checkin_min: number;
};

export type Targets = { minutes: number; cards: number; questions: number; cars: number };

export const DEFAULT_LINKS = [
  { label: "UWorld", url: "https://www.uworld.com/" },
  { label: "AAMC MCAT prep", url: "https://students-residents.aamc.org/prepare-mcat-exam/prepare-mcat-exam" },
  { label: "Khan Academy MCAT", url: "https://www.khanacademy.org/test-prep/mcat" },
  { label: "Jack Westin daily CARS", url: "https://jackwestin.com/daily-cars-practice" },
  { label: "r/MCAT", url: "https://www.reddit.com/r/Mcat/" },
];

export const DEFAULT_SETTINGS: Settings = {
  exam_date: null,
  plan_start: null,
  hours: [5, 4, 4, 4, 4, 4, 6],
  days_off: [],
  day_start_min: 9 * 60,
  new_per_day: 20,
  max_reviews: 250,
  retention: 0.9,
  time_zone: "America/New_York",
  schedule_zone: "",
  features: DEFAULT_FEATURES,
  targets: { minutes: 360, cards: 150, questions: 60, cars: 3 },
  focus: { work: 50, rest: 10 },
  links: DEFAULT_LINKS,
  light_day: 0,
  logistics_done: [],
  notify: { blocks: true, lead_min: 10, morning: true, morning_min: 7 * 60 + 30, checkin: true, checkin_min: 21 * 60 },
};

export async function getSettings(): Promise<Settings> {
  const rows = await all<{ key: string; value: string }>("SELECT key, value FROM settings");
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (!(r.key in DEFAULT_SETTINGS)) continue;
    try {
      s[r.key] = JSON.parse(r.value);
    } catch {
      // keep the default
    }
  }
  s.features = cleanFeatures(s.features);
  s.notify = { ...DEFAULT_SETTINGS.notify, ...(s.notify as Partial<Notify>) };
  return s as Settings;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Validates and saves whichever known keys are present; returns the result. */
export async function saveSettings(patch: Record<string, unknown>): Promise<Settings> {
  const clean: Partial<Settings> = {};
  const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
  if ("exam_date" in patch) clean.exam_date = typeof patch.exam_date === "string" && DATE.test(patch.exam_date) ? patch.exam_date : null;
  if ("plan_start" in patch) clean.plan_start = typeof patch.plan_start === "string" && DATE.test(patch.plan_start) ? patch.plan_start : null;
  if (Array.isArray(patch.hours) && patch.hours.length === 7) clean.hours = patch.hours.map((h) => num(Number(h), 0, 14) ?? 0);
  if (Array.isArray(patch.days_off)) clean.days_off = [...new Set(patch.days_off.filter((d): d is string => typeof d === "string" && DATE.test(d)))].sort();
  if ("day_start_min" in patch) clean.day_start_min = Math.round(num(patch.day_start_min, 0, 20 * 60) ?? DEFAULT_SETTINGS.day_start_min);
  if ("new_per_day" in patch) clean.new_per_day = Math.round(num(patch.new_per_day, 0, 500) ?? DEFAULT_SETTINGS.new_per_day);
  if ("max_reviews" in patch) clean.max_reviews = Math.round(num(patch.max_reviews, 10, 5000) ?? DEFAULT_SETTINGS.max_reviews);
  if ("retention" in patch) clean.retention = num(patch.retention, 0.7, 0.97) ?? DEFAULT_SETTINGS.retention;
  if (typeof patch.time_zone === "string") {
    try {
      clean.time_zone = new Intl.DateTimeFormat("en-US", { timeZone: patch.time_zone }).resolvedOptions().timeZone;
    } catch {
      // ignore an unknown zone
    }
  }
  if (clean.time_zone) {
    const was = await getSettings();
    if (clean.time_zone !== was.time_zone) {
      // Blocks are clock times, so after a move the Schedule asks whether to shift them (app/api/tasks/zone).
      const from = was.schedule_zone || was.time_zone;
      const t = localDate(new Date(), from);
      const upcoming = await all("SELECT 1 FROM tasks WHERE done = 0 AND start_min IS NOT NULL AND kind != 'exam' AND date >= ? LIMIT 1", [t]);
      clean.schedule_zone = upcoming.length && !sameClock(from, clean.time_zone, t) ? from : "";
    }
  }
  if ("features" in patch) clean.features = cleanFeatures(patch.features);
  if (patch.targets && typeof patch.targets === "object") {
    const t = patch.targets as Record<string, unknown>;
    const n = (v: unknown, hi: number) => Math.round(num(Number(v), 0, hi) ?? 0);
    clean.targets = { minutes: n(t.minutes, 16 * 60), cards: n(t.cards, 5000), questions: n(t.questions, 1000), cars: n(t.cars, 50) };
  }
  if (patch.focus && typeof patch.focus === "object") {
    const f = patch.focus as Record<string, unknown>;
    clean.focus = { work: Math.round(num(Number(f.work), 5, 180) ?? 50), rest: Math.round(num(Number(f.rest), 1, 60) ?? 10) };
  }
  if (Array.isArray(patch.links)) {
    clean.links = patch.links
      .map((l) => (l && typeof l === "object" ? (l as Record<string, unknown>) : {}))
      .map((l) => ({ label: String(l.label ?? "").trim().slice(0, 80), url: String(l.url ?? "").trim() }))
      .filter((l) => l.label && /^https?:\/\/\S+$/i.test(l.url))
      .slice(0, 40);
  }
  if ("light_day" in patch) clean.light_day = Math.round(num(Number(patch.light_day), -1, 6) ?? -1);
  if (Array.isArray(patch.logistics_done)) clean.logistics_done = [...new Set(patch.logistics_done.filter((x): x is string => typeof x === "string"))].slice(0, 100);
  if (patch.notify && typeof patch.notify === "object") {
    const n = patch.notify as Record<string, unknown>;
    const d = DEFAULT_SETTINGS.notify;
    const time = (v: unknown, def: number) => Math.round(num(Number(v), 0, 24 * 60 - 1) ?? def);
    clean.notify = {
      blocks: typeof n.blocks === "boolean" ? n.blocks : d.blocks,
      lead_min: Math.round(num(Number(n.lead_min), 0, 120) ?? d.lead_min),
      morning: typeof n.morning === "boolean" ? n.morning : d.morning,
      morning_min: time(n.morning_min, d.morning_min),
      checkin: typeof n.checkin === "boolean" ? n.checkin : d.checkin,
      checkin_min: time(n.checkin_min, d.checkin_min),
    };
  }
  for (const [k, v] of Object.entries(clean)) {
    await run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [k, JSON.stringify(v)]);
  }
  return getSettings();
}
