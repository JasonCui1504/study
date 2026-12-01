import { all, one } from "./db";
import { TOPICS } from "./outline";
import { SECTION_MAX, SECTION_MIN, SECTIONS, type SectionId } from "./sections";
import { addDays } from "./time";

// How weak each outline topic is, from everything the app knows:
//   confidence  your 1–5 rating on the Outline page
//   accuracy    practice questions on the topic (logged sets + the question bank)
//   mistakes    mistakes tagged with the topic in the last 60 days
//   section     the section's latest full-length score, and its practice accuracy
// Each signal is put on a 1 (strong) – 5 (weak) scale and averaged by weight.
// Signals with little data weigh less, so one bad set doesn't swamp the rest.
// The planner uses `score` to give weak topics more time.

export type Signals = {
  confidence: number; // 0 = not rated
  answered: number;
  correct: number;
  mistakes: number;
};

export type TopicWeakness = Signals & {
  topic_id: string;
  section: SectionId;
  name: string;
  /** 1 (strong) – 5 (weak). */
  score: number;
  /** Plain-language reasons, strongest first. */
  why: string[];
};

export type SectionSignals = { answered: number; correct: number; examScore: number | null };

export type WeaknessData = { topics: Record<string, Signals>; sections: Record<string, SectionSignals> };

const clamp = (v: number) => Math.min(5, Math.max(1, v));

export function computeWeakness({ topics, sections }: WeaknessData): TopicWeakness[] {
  const sectionScore = (id: string) => {
    const s = sections[id];
    if (!s) return null;
    const parts: { v: number; w: number }[] = [];
    if (s.examScore != null) parts.push({ v: clamp(1 + (4 * (SECTION_MAX - s.examScore)) / (SECTION_MAX - SECTION_MIN)), w: 1 });
    if (s.answered >= 10) parts.push({ v: clamp(1 + 4 * (1 - s.correct / s.answered) * 1.6), w: s.answered / (s.answered + 40) });
    const w = parts.reduce((a, p) => a + p.w, 0);
    return w ? parts.reduce((a, p) => a + p.v * p.w, 0) / w : null;
  };

  return TOPICS.map((t) => {
    const s = topics[t.id] ?? { confidence: 0, answered: 0, correct: 0, mistakes: 0 };
    const parts: { v: number; w: number; why?: string }[] = [];
    if (s.confidence) parts.push({ v: 6 - s.confidence, w: 1, why: s.confidence <= 2 ? `confidence ${s.confidence}/5` : undefined });
    else parts.push({ v: 3, w: 0.4 });
    if (s.answered) {
      const acc = s.correct / s.answered;
      // 100% → 1, 75% → 2.6, 50% → 4.2, below ~45% → 5
      parts.push({
        v: clamp(1 + 4 * (1 - acc) * 1.6),
        w: (2 * s.answered) / (s.answered + 10),
        why: acc < 0.7 ? `${Math.round(acc * 100)}% on ${s.answered} ${s.answered === 1 ? "question" : "questions"}` : undefined,
      });
    }
    if (s.mistakes) parts.push({ v: clamp(2 + s.mistakes), w: 0.6, why: s.mistakes >= 2 ? `${s.mistakes} recent mistakes` : undefined });
    const sec = sectionScore(t.section);
    if (sec != null) parts.push({ v: sec, w: 0.5, why: sec >= 3.5 ? "weak section overall" : undefined });
    const w = parts.reduce((a, p) => a + p.w, 0);
    const score = parts.reduce((a, p) => a + p.v * p.w, 0) / w;
    return {
      ...s,
      topic_id: t.id,
      section: t.section,
      name: t.name,
      score: Math.round(score * 100) / 100,
      why: parts.filter((p) => p.why).sort((a, b) => b.v * b.w - a.v * a.w).map((p) => p.why!),
    };
  });
}

/** Loads every signal from the database. */
export async function loadWeaknessData(today: string): Promise<WeaknessData> {
  const since = addDays(today, -59);
  const [ratings, sets, attempts, mistakes, exams, cars] = await Promise.all([
    all<{ topic_id: string; confidence: number }>("SELECT topic_id, confidence FROM topic_ratings"),
    all<{ section: string; topic_id: string | null; total: number; correct: number }>(
      "SELECT section, topic_id, SUM(total) AS total, SUM(correct) AS correct FROM practice_sets GROUP BY section, topic_id"
    ),
    all<{ section: string; topic_id: string | null; total: number; correct: number }>(
      `SELECT q.section, q.topic_id, COUNT(*) AS total, SUM(a.correct) AS correct
       FROM question_attempts a JOIN questions q ON q.id = a.question_id GROUP BY q.section, q.topic_id`
    ),
    all<{ topic_id: string; n: number }>("SELECT topic_id, COUNT(*) AS n FROM mistakes WHERE topic_id IS NOT NULL AND date >= ? GROUP BY topic_id", [since]),
    all<{ cp: number | null; cars: number | null; bb: number | null; ps: number | null }>(
      "SELECT cp, cars, bb, ps FROM exams WHERE kind = 'full_length' ORDER BY date DESC, id DESC LIMIT 3"
    ),
    one<{ q: number; c: number }>("SELECT SUM(questions) AS q, SUM(correct) AS c FROM cars_passages"),
  ]);

  const topics: Record<string, Signals> = {};
  const get = (id: string) => (topics[id] ??= { confidence: 0, answered: 0, correct: 0, mistakes: 0 });
  for (const r of ratings) get(r.topic_id).confidence = Number(r.confidence);
  for (const m of mistakes) get(m.topic_id).mistakes = Number(m.n);

  const sections: Record<string, SectionSignals> = {};
  for (const s of SECTIONS) {
    // Average of the last three full-lengths that scored this section.
    const scores = exams.map((e) => e[s.id]).filter((v): v is number => v != null);
    sections[s.id] = { answered: 0, correct: 0, examScore: scores.length ? scores.reduce((a, b) => a + Number(b), 0) / scores.length : null };
  }
  for (const r of [...sets, ...attempts]) {
    const total = Number(r.total);
    const correct = Number(r.correct ?? 0);
    const t = TOPICS.find((x) => x.id === r.topic_id);
    if (t) {
      get(t.id).answered += total;
      get(t.id).correct += correct;
    }
    const sec = t?.section ?? r.section;
    if (sections[sec]) {
      sections[sec].answered += total;
      sections[sec].correct += correct;
    }
  }
  // CARS passages count toward the CARS section.
  if (cars && Number(cars.q)) {
    sections.cars.answered += Number(cars.q);
    sections.cars.correct += Number(cars.c);
  }
  return { topics, sections };
}

export async function weakness(today: string): Promise<TopicWeakness[]> {
  return computeWeakness(await loadWeaknessData(today));
}
