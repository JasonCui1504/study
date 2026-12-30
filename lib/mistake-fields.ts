import { topic } from "./outline";
import { bad, DATE, int, str } from "./route";
import { MEDIA_HASH } from "./media";
import { MISTAKE_REASONS } from "./mistake-reasons";
import { SECTION_IDS } from "./sections";

const posId = (v: unknown) => {
  const n = int(v);
  return n != null && n > 0 ? n : null;
};

/** Screenshot hashes from a request (at most 10). */
export function imageList(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.map(String))].filter((h) => MEDIA_HASH.test(h)).slice(0, 10) : [];
}

export function mistakeFields(b: Record<string, unknown>) {
  const date = str(b.date);
  if (!DATE.test(date)) throw bad("A date is required");
  const t = topic(str(b.topic_id));
  return {
    date,
    source: str(b.source),
    section: SECTION_IDS.includes(str(b.section)) ? str(b.section) : t?.section ?? "",
    topic_id: t?.id ?? null,
    reason: MISTAKE_REASONS.some((r) => r.id === str(b.reason)) ? str(b.reason) : "content",
    question: str(b.question),
    takeaway: str(b.takeaway),
    exam_id: posId(b.exam_id),
    question_id: posId(b.question_id),
  };
}
