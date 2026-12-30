import { addCards } from "../../../lib/card-store";
import { one, run } from "../../../lib/db";
import { mediaMarkup } from "../../../lib/media";
import { plain } from "../../../lib/markup";
import { imageList, mistakeFields } from "../../../lib/mistake-fields";
import { ownDeck } from "../../../lib/own-cards";
import { bad, body, HttpError, int, route, str } from "../../../lib/route";

// The quick card form. kind "missed": logs the question in the mistake log and,
// if a fact was written, makes its card in the Mistakes deck. With `mistake_id`
// the card is added to a mistake already logged. kind "weak": just the card.
// The screenshot (or question text) goes under the answer, so the card itself
// stays one fact.

export const POST = route(async (request) => {
  const b = await body(request);
  const front = str(b.front).slice(0, 5000);
  const back = str(b.back).slice(0, 5000);
  const images = imageList(b.images);
  const missed = b.kind === "missed";
  const existing = int(b.mistake_id);
  const m = missed && existing ? await one<{ id: number; card_id: number | null }>("SELECT id, card_id FROM mistakes WHERE id = ?", [existing]) : null;
  if (missed && existing && !m) throw new HttpError(404, "Not found");
  const f = missed ? mistakeFields(b) : null;
  if (!front && (!missed || m)) throw bad("Write the one thing to remember");
  if (f && !m && !front && !f.question && !images.length) throw bad("Add a screenshot or the question's text");

  let cardId: number | null = null;
  if (front) {
    const question = f?.question.slice(0, 1500) ?? "";
    // A figure from the question bank needs its question; a screenshot already shows it.
    const extra = [...images.map(mediaMarkup), ...(question && (!images.length || f?.question_id) ? [question] : [])].join("\n");
    [cardId] = await addCards(await ownDeck(missed ? "missed" : "weak"), [
      { front, back, extra, topic_id: str(b.topic_id) || null, tags: missed ? "mistake" : "weak-spot" },
    ]);
  }
  let mistakeId = m ? Number(m.id) : null;
  if (m) {
    if (!m.card_id) await run("UPDATE mistakes SET card_id = ? WHERE id = ?", [cardId, m.id]);
  } else if (f) {
    const rs = await run(
      "INSERT INTO mistakes (date, source, section, topic_id, reason, question, takeaway, exam_id, question_id, images, card_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
      [f.date, f.source, f.section, f.topic_id, f.reason, f.question, back ? `${plain(front)} ${plain(back)}` : plain(front), f.exam_id, f.question_id, images.join(" "), cardId]
    );
    mistakeId = Number(rs.rows[0].id);
  }
  return Response.json({ mistake_id: mistakeId, card_id: cardId }, { status: 201 });
});
