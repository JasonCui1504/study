import { isStudy } from "./planner";
import { SECTIONS } from "./sections";
import { addDays, daysBetween, niceDate, weekday } from "./time";

// The Schedule's "Balance check": looks at one week of blocks and flags what's
// missing against common MCAT study advice, adjusted for how far out the exam is.
// Pure and client-safe, so it updates as you drag blocks around.
//
//   > 8 weeks out   content phase: mostly content review, some practice
//   4–8 weeks out   practice phase: mostly passages, a full-length every 1–2 weeks
//   ≤ 4 weeks out   final phase: a full-length every week, each with a review block
// Every phase: flashcards most days, CARS most days, all three science sections,
// and at least one rest or light day.

export type BalanceTask = { id: number; date: string; start_min: number | null; duration_min: number; kind: string; section: string; title: string };

export type Issue = {
  level: "high" | "medium" | "low";
  text: string;
  why: string;
  /** A built-in block that would fix it, and the day to put it on. */
  fix?: { block: string; date: string; label: string };
};

export type CategoryRow = { id: string; label: string; minutes: number; color: string; target?: [number, number] };

export type Phase = "content" | "practice" | "final";

export type Balance = {
  phase: Phase;
  phaseLabel: string;
  weeksLeft: number | null;
  study: number;
  work: number;
  rows: CategoryRow[];
  sections: CategoryRow[];
  issues: Issue[];
  perDay: { date: string; study: number; work: number }[];
};

// Target share of the week's study time per category, by phase.
const TARGETS: Record<Phase, Record<string, [number, number]>> = {
  content: { content: [0.4, 0.6], practice: [0.15, 0.3], cars: [0.08, 0.15], cards: [0.08, 0.15] },
  practice: { content: [0.15, 0.3], practice: [0.35, 0.5], cars: [0.1, 0.15], cards: [0.08, 0.12], exams: [0.1, 0.3] },
  final: { content: [0, 0.15], practice: [0.2, 0.4], cars: [0.08, 0.15], cards: [0.06, 0.12], exams: [0.3, 0.5] },
};

const CATS = [
  { id: "content", label: "Content review", color: "#3987e5", kinds: ["content", "weak"] },
  { id: "practice", label: "Practice questions", color: "#199e70", kinds: ["practice"] },
  { id: "cars", label: "CARS", color: "#c98500", kinds: ["cars"] },
  { id: "cards", label: "Flashcards", color: "#d55181", kinds: ["cards"] },
  { id: "exams", label: "Full-lengths & review", color: "#9085e9", kinds: ["full_length", "review"] },
  { id: "other", label: "Other study", color: "#8aa498", kinds: ["custom"] },
];

const catOf = (t: BalanceTask) => (t.section === "cars" && t.kind !== "full_length" ? "cars" : CATS.find((c) => c.kinds.includes(t.kind))?.id ?? "other");
const pct = (x: number) => `${Math.round(x * 100)}%`;
const h = (m: number) => `${Math.round((m / 60) * 10) / 10}h`;

export function analyzeWeek({
  tasks,
  weekStart,
  today,
  examDate,
  weeklyHours,
  daysOff = [],
}: {
  tasks: BalanceTask[];
  weekStart: string;
  today: string;
  examDate: string | null;
  weeklyHours: number;
  daysOff?: string[];
}): Balance {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const inWeek = tasks.filter((t) => t.date >= days[0] && t.date <= days[6]);
  const study = inWeek.filter((t) => isStudy(t.kind));
  const work = inWeek.filter((t) => t.kind === "work");
  const studyMin = study.reduce((a, t) => a + t.duration_min, 0);
  const workMin = work.reduce((a, t) => a + t.duration_min, 0);

  const weeksLeft = examDate ? daysBetween(weekStart, examDate) / 7 : null;
  const phase: Phase = weeksLeft == null || weeksLeft > 8 ? "content" : weeksLeft > 4 ? "practice" : "final";
  const phaseLabel =
    weeksLeft == null
      ? "Content phase (set your exam date in Settings for phase-aware advice)"
      : weeksLeft <= 0
        ? "Exam week"
        : `${phase === "content" ? "Content" : phase === "practice" ? "Practice" : "Final"} phase · ${Math.max(0, Math.ceil(weeksLeft))} weeks to the exam`;
  const targets = TARGETS[phase];

  const byCat = (id: string) => study.filter((t) => catOf(t) === id);
  const mins = (list: BalanceTask[]) => list.reduce((a, t) => a + t.duration_min, 0);
  const rows: CategoryRow[] = CATS.map((c) => ({ id: c.id, label: c.label, color: c.color, minutes: mins(byCat(c.id)), target: targets[c.id] })).filter(
    (r) => r.minutes > 0 || r.target
  );
  const science = SECTIONS.filter((s) => s.id !== "cars");
  const sciMin = (sec: string) => mins(study.filter((t) => t.section === sec && ["content", "weak", "practice"].includes(t.kind)));
  const sections: CategoryRow[] = science.map((s) => ({ id: s.id, label: s.short, color: s.color, minutes: sciMin(s.id) }));
  const sciTotal = sections.reduce((a, s) => a + s.minutes, 0);

  const perDay = days.map((d) => ({
    date: d,
    study: mins(study.filter((t) => t.date === d)),
    work: mins(work.filter((t) => t.date === d)),
  }));
  const daysWith = (pred: (t: BalanceTask) => boolean) => new Set(study.filter(pred).map((t) => t.date)).size;

  // Where a fix goes: the remaining (today or later) day with the least study and the most room, that doesn't already have that kind.
  const open = days.filter((d) => d >= today && !daysOff.includes(d) && d !== examDate);
  const dayFor = (kind?: string, prefer?: (d: string) => boolean) => {
    const pool = open.filter((d) => !kind || !inWeek.some((t) => t.date === d && t.kind === kind));
    const list = (prefer ? pool.filter(prefer) : []).length ? pool.filter(prefer!) : pool;
    return list.sort((a, b) => {
      const pa = perDay.find((p) => p.date === a)!;
      const pb = perDay.find((p) => p.date === b)!;
      return pa.study + pa.work - (pb.study + pb.work);
    })[0];
  };
  const fix = (block: string, label: string, kind?: string, prefer?: (d: string) => boolean): Issue["fix"] => {
    const date = dayFor(kind, prefer);
    return date ? { block, date, label: `Add ${label} on ${niceDate(date, { weekday: "short" })}` } : undefined;
  };

  const issues: Issue[] = [];
  const add = (i: Issue) => issues.push(i);
  if (weeksLeft != null && weeksLeft <= 0) return { phase, phaseLabel, weeksLeft, study: studyMin, work: workMin, rows, sections, issues, perDay };

  if (!study.length) {
    add({
      level: "medium",
      text: "Nothing to study is planned this week yet.",
      why: "Drag blocks from the left onto the calendar, or tap one and then tap a time.",
      fix: fix("b:cards", "flashcards", "cards"),
    });
    return { phase, phaseLabel, weeksLeft, study: studyMin, work: workMin, rows, sections, issues, perDay };
  }

  // Hours vs what Settings says you have.
  if (weeklyHours > 0 && studyMin < weeklyHours * 60 * 0.8)
    add({ level: "medium", text: `${h(studyMin)} of study planned, vs the ${weeklyHours}h/week in your Settings.`, why: "Fill the gaps between WORK blocks, or lower your weekly hours in Settings if that's the real number." });
  if (weeklyHours > 0 && studyMin > weeklyHours * 60 * 1.25)
    add({ level: "low", text: `${h(studyMin)} planned is well over your ${weeklyHours}h/week.`, why: "Overfull weeks tend to slip. Leave some slack." });

  // Overlaps with WORK.
  for (const s of study) {
    if (s.start_min == null) continue;
    const clash = work.find((w) => w.date === s.date && w.start_min != null && s.start_min! < w.start_min + w.duration_min && w.start_min < s.start_min! + s.duration_min);
    if (clash) add({ level: "high", text: `“${s.title}” on ${niceDate(s.date, { weekday: "short" })} overlaps WORK.`, why: "WORK time isn't available for studying. Drag the block to a free slot." });
  }

  // Flashcards most days.
  const cardDays = daysWith((t) => t.kind === "cards");
  if (cardDays < 5)
    add({
      level: cardDays === 0 ? "high" : "medium",
      text: cardDays === 0 ? "No flashcard time this week." : `Flashcards on only ${cardDays} day${cardDays === 1 ? "" : "s"}.`,
      why: "Spaced repetition only works if you review most days; a missed day doubles the next one.",
      fix: fix("b:cards", "flashcards", "cards"),
    });

  // CARS most days.
  const carsDays = daysWith((t) => catOf(t) === "cars");
  if (carsDays < 3)
    add({
      level: carsDays === 0 ? "high" : "medium",
      text: carsDays === 0 ? "No CARS practice this week." : `CARS on only ${carsDays} day${carsDays === 1 ? "" : "s"}.`,
      why: "CARS improves with frequent, timed practice: aim for passages on at least 3–5 days a week.",
      fix: fix("b:cars", "CARS", "cars"),
    });

  // All three science sections.
  for (const s of sections) {
    const block = phase === "content" ? `b:content-${s.id}` : `b:practice-${s.id}`;
    const what = phase === "content" ? `${s.label} content` : `${s.label} passages`;
    if (s.minutes === 0)
      add({ level: "high", text: `No ${s.label} this week.`, why: `Every science section needs time each week so nothing goes cold.`, fix: fix(block, what) });
    else if (sciTotal >= 240 && s.minutes / sciTotal < 0.15)
      add({
        level: "medium",
        text: `${s.label} is only ${pct(s.minutes / sciTotal)} of your science time.`,
        why: "B/B and C/P usually need the most time, but P/S is a full quarter of your score.",
        fix: fix(block, what),
      });
  }

  // Phase mix.
  const share = (id: string) => (studyMin ? mins(byCat(id)) / studyMin : 0);
  const weakestSci = sections.slice().sort((a, b) => a.minutes - b.minutes)[0]?.id ?? "bb";
  if (targets.content && share("content") < targets.content[0] && studyMin >= 300)
    add({
      level: phase === "content" ? "medium" : "low",
      text: `Content review is ${pct(share("content"))} of the week (aim for ${pct(targets.content[0])}–${pct(targets.content[1])} in this phase).`,
      why: phase === "content" ? "This far out, most of your time should go to learning the content." : "Keep some content review going to patch the gaps practice finds.",
      fix: fix(`b:content-${weakestSci}`, "content review"),
    });
  if (targets.practice && share("practice") < targets.practice[0] && studyMin >= 300)
    add({
      level: phase === "content" ? "low" : "high",
      text: `Practice questions are ${pct(share("practice"))} of the week (aim for ${pct(targets.practice[0])}–${pct(targets.practice[1])}).`,
      why: phase === "content" ? "Mixing in passages early shows how the content gets tested." : "Passage practice is what moves scores at this stage.",
      fix: fix(`b:practice-${weakestSci}`, "practice passages"),
    });
  if (phase === "content" && share("content") > 0.8 && studyMin >= 300)
    add({ level: "low", text: "Almost all content review, no testing.", why: "Reading without questions overestimates what you know.", fix: fix("b:qbank", "a question block") });

  // Full-lengths.
  const fls = (from: string, to: string) => tasks.filter((t) => t.kind === "full_length" && t.date >= from && t.date <= to);
  const weekend = (d: string) => weekday(d) === 0 || weekday(d) === 6;
  const flDays = (examDate ? (d: string) => daysBetween(d, examDate) >= 7 : () => true);
  if (phase === "final" && !fls(days[0], days[6]).length && (weeksLeft ?? 0) > 1)
    add({ level: "high", text: "No full-length this week.", why: "In the last month, take one full-length a week under test conditions.", fix: fix("b:fl", "a full-length", "full_length", (d) => weekend(d) && flDays(d)) });
  if (phase === "practice" && !fls(addDays(days[0], -7), days[6]).length)
    add({ level: "medium", text: "No full-length this week or last.", why: "From about 8 weeks out, a full-length every 1–2 weeks builds stamina and shows where you are.", fix: fix("b:fl", "a full-length", "full_length", weekend) });
  for (const fl of fls(days[0], days[6])) {
    const reviewed = tasks.some((t) => t.kind === "review" && t.date >= fl.date && t.date <= addDays(fl.date, 2) && t.id !== fl.id);
    if (!reviewed) {
      const next = open.find((d) => d > fl.date) ?? addDays(fl.date, 1);
      add({
        level: "high",
        text: `The full-length on ${niceDate(fl.date, { weekday: "short" })} has no review block after it.`,
        why: "Most of a full-length's value is in the review: plan 4+ hours within a day or two.",
        fix: { block: "b:fl-review", date: next, label: `Add a review on ${niceDate(next, { weekday: "short" })}` },
      });
    }
  }

  // Review of practice.
  if (mins(byCat("practice")) >= 120 && !study.some((t) => t.kind === "review" || t.kind === "weak"))
    add({ level: "low", text: "Practice but no time set aside to review mistakes.", why: "Logging and re-quizzing misses is where practice turns into points.", fix: fix("b:mistakes", "a mistake review") });

  // Rest and overload.
  const restDay = perDay.some((p) => p.study < 60) || inWeek.some((t) => t.kind === "rest" && t.duration_min >= 60);
  if (!restDay)
    add({ level: "medium", text: "No rest or light day this week.", why: "One lighter day a week protects the other six. Burnout costs more than a day off.", fix: fix("b:rest-day", "a rest day") });
  for (const p of perDay)
    if (p.study > 600)
      add({ level: "medium", text: `${niceDate(p.date, { weekday: "short" })} has ${h(p.study)} of study.`, why: "Past ~8–10 hours a day, retention drops. Spread it out." });

  const order = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { phase, phaseLabel, weeksLeft, study: studyMin, work: workMin, rows, sections, issues, perDay };
}
