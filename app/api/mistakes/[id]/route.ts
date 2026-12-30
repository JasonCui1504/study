import { one, run } from "../../../../lib/db";
import { dropUnused } from "../../../../lib/media-store";
import { imageList, mistakeFields } from "../../../../lib/mistake-fields";
import { body, HttpError, id, route } from "../../../../lib/route";

export const PATCH = route<{ id: string }>(async (request, p) => {
  const mid = id(p.id);
  const b = await body(request);
  const f = mistakeFields(b);
  const old = await one<{ images: string }>("SELECT images FROM mistakes WHERE id = ?", [mid]);
  if (!old) throw new HttpError(404, "Not found");
  const images = "images" in b ? imageList(b.images).join(" ") : old.images;
  await run("UPDATE mistakes SET date = ?, source = ?, section = ?, topic_id = ?, reason = ?, question = ?, takeaway = ?, exam_id = ?, images = ? WHERE id = ?", [
    f.date,
    f.source,
    f.section,
    f.topic_id,
    f.reason,
    f.question,
    f.takeaway,
    f.exam_id,
    images,
    mid,
  ]);
  await dropUnused(old.images.split(" ").filter((h) => h && !images.includes(h)));
  return { ok: true };
});

export const DELETE = route<{ id: string }>(async (_request, p) => {
  const mid = id(p.id);
  const old = await one<{ images: string }>("SELECT images FROM mistakes WHERE id = ?", [mid]);
  await run("DELETE FROM mistakes WHERE id = ?", [mid]);
  await dropUnused(old?.images.split(" ").filter(Boolean) ?? []);
  return { ok: true };
});
