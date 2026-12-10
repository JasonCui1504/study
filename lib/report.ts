// A study report for a date range: what was done, how it went, and how it
// compares with the period just before. Read by /print/report, which shows it
// as a printable page (Save as PDF) and as plain text to paste elsewhere.

import { all, one } from "./db";
import { checkinsBetween, type Checkin } from "./checkin";
import { MISTAKE_REASONS } from "./mistake-reasons";
import { topic } from "./outline";
import { NON_STUDY_SQL } from "./planner";
import { projection, type Projection } from "./projection";
import { minutesByDay } from "./queries";
import { SECTIONS, sectionShort } from "./sections";
import type { Settings } from "./settings";
import { addDays, daysBetween, hm, niceDate, weekStart } from "./time";
import { weakness, type TopicWeakness } from "./weakness";

export const RANGE_PRESETS = [
  { id: "7d", label: "Last 7 days" },
  { id: "14d", label: "Last 14 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "week", label: "This week" },
  { id: "lastweek", label: "Last week" },
  { id: "all", label: "All time" },
] as const;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** Longest range a report covers, so "all time" on years of data stays quick. */
const MAX_DAYS = 731;

/**
 * The dates a report covers. `to` never runs past today (the future has nothing to report),
 * and `from` never runs past `to`. A custom from/to wins over a preset.
 */
export async function resolveRange(t: string, q: { range?: string; from?: string; to?: string }): Promise<{ from: string; to: string; preset: string | null }> {
  if (q.from && ISO.test(q.from)) {
    let to = q.to && ISO.test(q.to) && q.to < t ? q.to : t;
    let from = q.from;
    if (from > to) [from, to] = [to, from > t ? t : from];
    if (daysBetween(from, to) >= MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
    return { from, to, preset: null };
  }
  const preset = RANGE_PRESETS.some((p) => p.id === q.range) ? q.range! : "7d";
  const ws = weekStart(t);
  if (preset === "week") return { from: ws, to: t, preset };
  if (preset === "lastweek") return { from: addDays(ws, -7), to: addDays(ws, -1), preset };
  if (preset === "all") {
    const first = await one<{ d: string | null }>(
      `SELECT MIN(d) AS d FROM (
         SELECT MIN(local_date) AS d FROM sessions UNION ALL SELECT MIN(local_date) FROM reviews
         UNION ALL SELECT MIN(date) FROM practice_sets UNION ALL SELECT MIN(local_date) FROM question_attempts
         UNION ALL SELECT MIN(date) FROM cars_passages UNION ALL SELECT MIN(date) FROM exams)`
    );
    const d = first?.d && first.d < t ? first.d : t;
    return { from: daysBetween(d, t) >= MAX_DAYS ? addDays(t, -(MAX_DAYS - 1)) : d, to: t, preset };
  }
  const n = { "7d": 7, "14d": 14, "30d": 30 }[preset as "7d" | "14d" | "30d"];
  return { from: addDays(t, -(n - 1)), to: t, preset };
}

export type SectionRow = { id: string; label: string; minutes: number; questions: number; correct: number; mistakes: number };
export type ExamRow = { date: string; name: string; kind: string; cp: number | null; cars: number | null; bb: number | null; ps: number | null; total: number | null };

export type Report = {
  from: string;
  to: string;
  days: number;
  /** The same number of days just before `from`, for the "vs before" comparisons. */
  prevFrom: string;
  prevTo: string;
  examDate: string | null;
  /** Days from today to the exam (null with no exam date, or once it's passed). */
  daysToExam: number | null;
  time: { minutes: number; prev: number; sessions: number; daysStudied: number; bestDay: { date: string; minutes: number } | null };
  /** Per day, or per week (Monday date) when the range is long: minutes by section ("" = general). */
  chart: { unit: "day" | "week"; points: { date: string; bySection: Record<string, number>; total: number }[] };
  plan: { planned: number; studiedOnPlanned: number; tasks: number; done: number } | null;
  cards: { reviews: number; prev: number; matureReviews: number; recalled: number; days: number };
  questions: { total: number; correct: number; prev: number; prevCorrect: number };
  cars: { passages: number; questions: number; correct: number; seconds: number };
  sections: SectionRow[];
  exams: ExamRow[];
  mistakes: { total: number; byReason: { label: string; n: number }[]; topics: { name: string; section: string; n: number }[] };
  checkins: Checkin[];
  weak: TopicWeakness[];
  projection: Projection | null;
};

const num = (v: unknown) => Number(v ?? 0);

export async function buildReport(settings: Settings, today: string, from: string, to: string): Promise<Report> {
  const f = settings.features;
  const days = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(from, -days);
  // The plan is judged on days that are over, so a range ending today isn't marked down for tonight's blocks.
  const planTo = to < today ? to : addDays(today, -1);

  const [byDay, prevByDay, sessionCount, planned, tasks, reviews, prevReviews, sets, bank, carsRows, exams, mistakeRows, checkins] = await Promise.all([
    minutesByDay(from, to),
    minutesByDay(prevFrom, prevTo),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE ended_at IS NOT NULL AND local_date BETWEEN ? AND ?", [from, to]),
    all<{ date: string; m: number }>(
      `SELECT date, SUM(duration_min) AS m FROM tasks WHERE date BETWEEN ? AND ? AND kind NOT IN ${NON_STUDY_SQL} GROUP BY date`,
      [from, planTo]
    ),
    one<{ n: number; done: number }>(`SELECT COUNT(*) AS n, SUM(done) AS done FROM tasks WHERE date BETWEEN ? AND ? AND kind NOT IN ${NON_STUDY_SQL}`, [from, planTo]),
    all<{ local_date: string; n: number; mature: number; ok: number }>(
      `SELECT local_date, COUNT(*) AS n, SUM(prev_state = 2) AS mature, SUM(prev_state = 2 AND rating > 1) AS ok
       FROM reviews WHERE local_date BETWEEN ? AND ? GROUP BY local_date`,
      [from, to]
    ),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM reviews WHERE local_date BETWEEN ? AND ?", [prevFrom, prevTo]),
    all<{ section: string; prev: number; total: number; correct: number }>(
      `SELECT section, date < ? AS prev, SUM(total) AS total, SUM(correct) AS correct FROM practice_sets
       WHERE date BETWEEN ? AND ? GROUP BY section, date < ?`,
      [from, prevFrom, to, from]
    ),
    all<{ section: string; prev: number; total: number; correct: number }>(
      `SELECT q.section, a.local_date < ? AS prev, COUNT(*) AS total, SUM(a.correct) AS correct
       FROM question_attempts a JOIN questions q ON q.id = a.question_id
       WHERE a.local_date BETWEEN ? AND ? GROUP BY q.section, a.local_date < ?`,
      [from, prevFrom, to, from]
    ),
    all<{ prev: number; n: number; questions: number; correct: number; seconds: number }>(
      `SELECT date < ? AS prev, COUNT(*) AS n, SUM(questions) AS questions, SUM(correct) AS correct, SUM(seconds) AS seconds
       FROM cars_passages WHERE date BETWEEN ? AND ? GROUP BY date < ?`,
      [from, prevFrom, to, from]
    ),
    all<Omit<ExamRow, "total">>("SELECT date, name, kind, cp, cars, bb, ps FROM exams WHERE date BETWEEN ? AND ? ORDER BY date, id", [from, to]),
    all<{ section: string; reason: string; topic_id: string | null; n: number }>(
      "SELECT section, reason, topic_id, COUNT(*) AS n FROM mistakes WHERE date BETWEEN ? AND ? GROUP BY section, reason, topic_id",
      [from, to]
    ),
    f.checkin ? checkinsBetween(from, to) : Promise.resolve([]),
  ]);

  // Study time
  const dayTotal = (rec?: Record<string, number>) => (rec ? Object.values(rec).reduce((a, b) => a + b, 0) : 0);
  let minutes = 0;
  let daysStudied = 0;
  let bestDay: Report["time"]["bestDay"] = null;
  const bySection: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rec = byDay.get(d);
    const m = dayTotal(rec);
    minutes += m;
    if (m > 0) daysStudied++;
    if (m > 0 && (!bestDay || m > bestDay.minutes)) bestDay = { date: d, minutes: m };
    for (const [k, v] of Object.entries(rec ?? {})) bySection[k] = (bySection[k] ?? 0) + v;
  }
  let prevMinutes = 0;
  for (const rec of prevByDay.values()) prevMinutes += dayTotal(rec);

  // Chart: daily bars up to about two months, weekly after that.
  const unit = days > 62 ? "week" : "day";
  const points: Report["chart"]["points"] = [];
  for (let d = unit === "week" ? weekStart(from) : from; d <= to; d = addDays(d, unit === "week" ? 7 : 1)) {
    const rec: Record<string, number> = {};
    const end = unit === "week" ? addDays(d, 6) : d;
    for (let x = d; x <= end; x = addDays(x, 1)) {
      if (x < from || x > to) continue;
      for (const [k, v] of Object.entries(byDay.get(x) ?? {})) rec[k] = (rec[k] ?? 0) + v;
    }
    points.push({ date: d, bySection: rec, total: dayTotal(rec) });
  }

  // Plan: studied ÷ planned time on the days that had a plan.
  const plannedMin = planned.reduce((s, p) => s + num(p.m), 0);
  const plan =
    f.schedule && plannedMin > 0
      ? {
          planned: plannedMin,
          studiedOnPlanned: planned.reduce((s, p) => s + dayTotal(byDay.get(p.date)), 0),
          tasks: num(tasks?.n),
          done: num(tasks?.done),
        }
      : null;

  // Questions: logged sets + question-bank attempts + CARS passages, per section.
  const questionsBy: Record<string, { total: number; correct: number }> = {};
  let prevQ = 0;
  let prevQc = 0;
  for (const r of [...sets, ...bank]) {
    if (num(r.prev)) {
      prevQ += num(r.total);
      prevQc += num(r.correct);
      continue;
    }
    const k = r.section || "";
    questionsBy[k] = { total: (questionsBy[k]?.total ?? 0) + num(r.total), correct: (questionsBy[k]?.correct ?? 0) + num(r.correct) };
  }
  const carsNow = carsRows.find((r) => !num(r.prev));
  const carsPrev = carsRows.find((r) => num(r.prev));
  const cars = { passages: num(carsNow?.n), questions: num(carsNow?.questions), correct: num(carsNow?.correct), seconds: num(carsNow?.seconds) };
  questionsBy.cars = { total: (questionsBy.cars?.total ?? 0) + cars.questions, correct: (questionsBy.cars?.correct ?? 0) + cars.correct };
  prevQ += num(carsPrev?.questions);
  prevQc += num(carsPrev?.correct);

  const mistakesBy: Record<string, number> = {};
  for (const r of mistakeRows) mistakesBy[r.section || ""] = (mistakesBy[r.section || ""] ?? 0) + num(r.n);

  const sections: SectionRow[] = [...SECTIONS.map((s) => ({ id: s.id as string, label: s.short as string })), { id: "", label: "General" }].map((s) => ({
    ...s,
    minutes: bySection[s.id] ?? 0,
    questions: questionsBy[s.id]?.total ?? 0,
    correct: questionsBy[s.id]?.correct ?? 0,
    mistakes: mistakesBy[s.id] ?? 0,
  }));

  // Mistakes
  const reasonN: Record<string, number> = {};
  const topicN: Record<string, number> = {};
  for (const r of mistakeRows) {
    reasonN[r.reason] = (reasonN[r.reason] ?? 0) + num(r.n);
    if (r.topic_id) topicN[r.topic_id] = (topicN[r.topic_id] ?? 0) + num(r.n);
  }
  const reasonLabel = (id: string) => MISTAKE_REASONS.find((m) => m.id === id)?.label ?? id;
  const mistakeTopics = Object.entries(topicN)
    .map(([id, n]) => ({ t: topic(id), n }))
    .filter((x) => x.t)
    .sort((a, b) => b.n - a.n)
    .slice(0, 5)
    .map((x) => ({ name: x.t!.name, section: sectionShort(x.t!.section), n: x.n }));

  // Snapshots as of today: weakest topics and the score projection.
  const [weak, proj] = await Promise.all([
    f.weak ? weakness(today).then((w) => [...w].sort((a, b) => b.score - a.score).filter((x) => x.score >= 3).slice(0, 5)) : Promise.resolve([]),
    f.exams && f.projection ? projection(today, settings.exam_date) : Promise.resolve(null),
  ]);

  return {
    from,
    to,
    days,
    prevFrom,
    prevTo,
    examDate: settings.exam_date,
    daysToExam: settings.exam_date && settings.exam_date > today ? daysBetween(today, settings.exam_date) : null,
    time: { minutes, prev: prevMinutes, sessions: num(sessionCount?.n), daysStudied, bestDay },
    chart: { unit, points },
    plan,
    cards: {
      reviews: reviews.reduce((s, r) => s + num(r.n), 0),
      prev: num(prevReviews?.n),
      matureReviews: reviews.reduce((s, r) => s + num(r.mature), 0),
      recalled: reviews.reduce((s, r) => s + num(r.ok), 0),
      days: reviews.length,
    },
    questions: {
      total: Object.values(questionsBy).reduce((s, q) => s + q.total, 0),
      correct: Object.values(questionsBy).reduce((s, q) => s + q.correct, 0),
      prev: prevQ,
      prevCorrect: prevQc,
    },
    cars,
    sections,
    exams: exams.map((e) => {
      const parts = [e.cp, e.cars, e.bb, e.ps];
      return { ...e, total: parts.every((p) => p != null) ? parts.reduce((s: number, p) => s + Number(p), 0) : null };
    }),
    mistakes: {
      total: mistakeRows.reduce((s, r) => s + num(r.n), 0),
      byReason: Object.entries(reasonN)
        .map(([id, n]) => ({ label: reasonLabel(id), n }))
        .sort((a, b) => b.n - a.n),
      topics: mistakeTopics,
    },
    checkins,
    weak,
    projection: proj,
  };
}

// ─── Wording shared by the page and the plain-text copy ──────────

export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

/** "+2h 10m vs before" style change, or null when the period before had nothing to compare with. */
export function change(now: number, prev: number, fmt: (n: number) => string = (n) => n.toLocaleString("en-US")): string | null {
  if (!prev) return null;
  if (now === prev) return "same as before";
  return `${now > prev ? "+" : "−"}${fmt(Math.abs(now - prev))} vs before`;
}

export function rangeLabel(from: string, to: string): string {
  const y = (d: string) => d.slice(0, 4);
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  if (from === to) return niceDate(from, { ...opts, weekday: "short", year: "numeric" });
  return `${niceDate(from, y(from) === y(to) ? opts : { ...opts, year: "numeric" })} – ${niceDate(to, { ...opts, year: "numeric" })}`;
}

const avg = (rows: Checkin[], k: "sleep" | "energy" | "stress") => {
  const v = rows.map((r) => r[k]).filter((x): x is number => x != null).map(Number);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function checkinAverages(rows: Checkin[]) {
  return { sleep: avg(rows, "sleep"), energy: avg(rows, "energy"), stress: avg(rows, "stress") };
}

/** The whole report as plain text, for pasting into a message or notes. */
export function reportText(r: Report, f: Settings["features"]): string {
  const L: string[] = [];
  L.push(`MCAT study report · ${rangeLabel(r.from, r.to)} (${r.days} day${r.days === 1 ? "" : "s"})`);
  if (r.daysToExam != null) L.push(`Exam in ${r.daysToExam} days (${niceDate(r.examDate!, { month: "short", day: "numeric", year: "numeric" })})`);
  L.push("");
  const tc = change(r.time.minutes, r.time.prev, hm);
  L.push(`Study time: ${hm(r.time.minutes)} over ${r.time.daysStudied} of ${r.days} days${r.time.daysStudied ? `, ${hm(r.time.minutes / r.time.daysStudied)} per study day` : ""}${tc ? ` (${tc})` : ""}`);
  if (r.plan) L.push(`Plan: ${pct(r.plan.studiedOnPlanned, r.plan.planned)} of planned time studied; ${r.plan.done} of ${r.plan.tasks} blocks done`);
  if (f.flashcards) {
    const cc = change(r.cards.reviews, r.cards.prev);
    L.push(`Flashcards: ${r.cards.reviews.toLocaleString("en-US")} reviews on ${r.cards.days} days${r.cards.matureReviews ? `, ${pct(r.cards.recalled, r.cards.matureReviews)} recalled` : ""}${cc ? ` (${cc})` : ""}`);
  }
  const qc = change(r.questions.total, r.questions.prev);
  L.push(`Questions: ${r.questions.total.toLocaleString("en-US")} answered, ${pct(r.questions.correct, r.questions.total)} correct${qc ? ` (${qc})` : ""}`);
  if (f.cars && r.cars.passages) L.push(`CARS: ${r.cars.passages} passage${r.cars.passages === 1 ? "" : "s"}, ${pct(r.cars.correct, r.cars.questions)} correct${r.cars.seconds ? `, ${Math.round(r.cars.seconds / r.cars.passages / 60)} min per passage` : ""}`);
  L.push("");
  L.push("By section:");
  for (const s of r.sections) {
    if (!s.minutes && !s.questions && !s.mistakes) continue;
    const bits = [hm(s.minutes)];
    if (s.questions) bits.push(`${s.questions} questions, ${pct(s.correct, s.questions)} correct`);
    if (s.mistakes) bits.push(`${s.mistakes} mistake${s.mistakes === 1 ? "" : "s"}`);
    L.push(`- ${s.label}: ${bits.join(" · ")}`);
  }
  if (f.exams && r.exams.length) {
    L.push("");
    L.push("Exams:");
    for (const e of r.exams) {
      const scores = [e.cp, e.cars, e.bb, e.ps].map((v) => v ?? "–").join("/");
      L.push(`- ${niceDate(e.date, { month: "short", day: "numeric" })} ${e.name}: ${e.total ?? "—"} (${scores})`);
    }
  }
  if (r.projection) L.push(`Projected score: ${r.projection.total.low}–${r.projection.total.high}`);
  if (f.mistakes && r.mistakes.total) {
    L.push("");
    L.push(`Mistakes: ${r.mistakes.total} logged. ${r.mistakes.byReason.map((m) => `${m.label} ${m.n}`).join(", ")}`);
    if (r.mistakes.topics.length) L.push(`Most missed: ${r.mistakes.topics.map((t) => `${t.name} (${t.n})`).join(", ")}`);
  }
  if (r.weak.length) {
    L.push("");
    L.push("Focus next:");
    for (const w of r.weak) L.push(`- ${w.name} (${sectionShort(w.section)})${w.why[0] ? `: ${w.why[0]}` : ""}`);
  }
  if (r.checkins.length) {
    const a = checkinAverages(r.checkins);
    L.push("");
    L.push(
      `Check-ins: ${r.checkins.length} of ${r.days} days.` +
        [a.sleep != null && ` Sleep ${a.sleep.toFixed(1)} h`, a.energy != null && ` energy ${a.energy.toFixed(1)}/5`, a.stress != null && ` stress ${a.stress.toFixed(1)}/5`]
          .filter(Boolean)
          .join(",")
    );
    const wins = r.checkins.filter((c) => c.win.trim()).slice(-5);
    if (wins.length) L.push(`Wins: ${wins.map((c) => c.win.trim()).join("; ")}`);
  }
  return L.join("\n");
}
