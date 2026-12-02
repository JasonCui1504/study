import { run } from "../../../lib/db";
import { practiceSetFields } from "../../../lib/practice-fields";
import { body, route } from "../../../lib/route";

export const POST = route(async (request) => {
  const f = practiceSetFields(await body(request));
  const rs = await run(
    "INSERT INTO practice_sets (date, source, section, topic_id, total, correct, minutes, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
    [f.date, f.source, f.section, f.topic_id, f.total, f.correct, f.minutes, f.notes]
  );
  return Response.json({ id: Number(rs.rows[0].id) }, { status: 201 });
});
