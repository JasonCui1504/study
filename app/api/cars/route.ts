import { run } from "../../../lib/db";
import { carsFields } from "../../../lib/practice-fields";
import { body, route } from "../../../lib/route";

export const POST = route(async (request) => {
  const f = carsFields(await body(request));
  const rs = await run(
    "INSERT INTO cars_passages (date, source, title, discipline, questions, correct, seconds, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
    [f.date, f.source, f.title, f.discipline, f.questions, f.correct, f.seconds, f.notes]
  );
  return Response.json({ id: Number(rs.rows[0].id) }, { status: 201 });
});
