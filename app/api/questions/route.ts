import { all, getDb } from "../../../lib/db";
import { QUESTION_COLS, questionArgs, questionFields } from "../../../lib/practice-fields";
import { bad, body, int, route } from "../../../lib/route";
import { SECTION_IDS } from "../../../lib/sections";

export type QuestionRow = {
  id: number;
  source: string;
  source_url: string;
  section: string;
  topic_id: string | null;
  passage: string;
  stem: string;
  choices: string;
  answer: number | null;
  explanation: string;
  tags: string;
  attempts: number;
  last_correct: number | null;
};

// GET: questions to practice. mode = unseen | missed (last try wrong) | all; filters section, topic, source.
export const GET = route(async (request) => {
  const q = request.nextUrl.searchParams;
  const where: string[] = [];
  const args: (string | number)[] = [];
  const section = q.get("section");
  if (section && SECTION_IDS.includes(section)) {
    where.push("q.section = ?");
    args.push(section);
  }
  const topic = q.get("topic");
  if (topic && /^[\w.]+$/.test(topic)) {
    where.push("(q.topic_id = ? OR q.topic_id LIKE ?)");
    args.push(topic, `${topic}.%`);
  }
  const source = q.get("source");
  if (source) {
    where.push("q.source = ?");
    args.push(source);
  }
  const mode = q.get("mode") ?? "unseen";
  if (mode === "unseen") where.push("NOT EXISTS (SELECT 1 FROM question_attempts a WHERE a.question_id = q.id)");
  if (mode === "missed") where.push("(SELECT a.correct FROM question_attempts a WHERE a.question_id = q.id ORDER BY a.id DESC LIMIT 1) = 0");
  const limit = Math.min(200, Math.max(1, int(q.get("limit"), 20)!));
  // Keep passage groups together: order by passage, then id; random start for "all".
  const rows = await all<QuestionRow>(
    `SELECT q.*, (SELECT COUNT(*) FROM question_attempts a WHERE a.question_id = q.id) AS attempts,
       (SELECT a.correct FROM question_attempts a WHERE a.question_id = q.id ORDER BY a.id DESC LIMIT 1) AS last_correct
     FROM questions q ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY ${q.get("shuffle") === "1" ? "RANDOM()" : "q.id"} LIMIT ?`,
    [...args, limit]
  );
  return { questions: rows.map((r) => ({ ...r, choices: JSON.parse(r.choices) as string[] })) };
});

// POST: one question ({…}) or many ({questions: […]}) from the importer.
export const POST = route(async (request) => {
  const b = await body(request);
  const list = Array.isArray(b.questions) ? b.questions : [b];
  if (!list.length) throw bad("Nothing to save");
  if (list.length > 500) throw bad("Save at most 500 questions at a time");
  const rows = list.map((x, i) => {
    if (!x || typeof x !== "object") throw bad(`Question ${i + 1} is empty`);
    try {
      return questionFields(x as Record<string, unknown>);
    } catch (err) {
      throw bad(`Question ${i + 1}: ${(err as Error).message}`);
    }
  });
  const db = await getDb();
  const rs = await db.batch(
    rows.map((r) => ({ sql: `INSERT INTO questions (${QUESTION_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`, args: questionArgs(r) })),
    "write"
  );
  return Response.json({ ids: rs.map((r) => Number(r.rows[0].id)) }, { status: 201 });
});
