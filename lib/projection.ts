import { all } from "./db";
import { SECTION_MAX, SECTION_MIN, SECTIONS, type SectionId } from "./sections";
import { daysBetween } from "./time";
import type { TopicWeakness } from "./weakness";

// A projected score range from logged full-lengths. Heuristic, not a promise:
//   level   recency-weighted mean of the last four full-lengths (AAMC ones count 1.5×)
//   trend   least-squares slope over all full-lengths, half of it carried to test day,
//           capped at −1 … +3 per section (scores level off near the end)
//   range   ± the spread of recent scores, at least 1 point per section

type Row = { id: number; date: string; name: string; cp: number | null; cars: number | null; bb: number | null; ps: number | null; aamc: number };

export type SectionProjection = { id: SectionId; latest: number | null; projected: number; low: number; high: number; n: number };
export type Projection = { sections: SectionProjection[]; total: { projected: number; low: number; high: number }; exams: number; aamc: number; daysLeft: number | null };

const clamp = (v: number) => Math.min(SECTION_MAX, Math.max(SECTION_MIN, v));

export async function projection(today: string, examDate: string | null): Promise<Projection | null> {
  const rows = await all<Row>(
    `SELECT e.id, e.date, e.name, e.cp, e.cars, e.bb, e.ps,
       (EXISTS (SELECT 1 FROM aamc_materials m WHERE m.exam_id = e.id) OR e.name LIKE '%AAMC%') AS aamc
     FROM exams e WHERE e.kind = 'full_length' ORDER BY e.date, e.id`
  );
  if (!rows.length) return null;
  const daysLeft = examDate && examDate > today ? daysBetween(today, examDate) : null;
  const sections: SectionProjection[] = [];
  for (const s of SECTIONS) {
    const pts = rows.filter((r) => r[s.id] != null).map((r) => ({ x: daysBetween(rows[0].date, r.date), y: Number(r[s.id]), aamc: !!Number(r.aamc) }));
    if (!pts.length) return null;
    const recent = pts.slice(-4).reverse();
    const rw = [1, 0.7, 0.5, 0.35];
    let sw = 0;
    let sy = 0;
    recent.forEach((p, i) => {
      const w = rw[i] * (p.aamc ? 1.5 : 1);
      sw += w;
      sy += w * p.y;
    });
    const level = sy / sw;
    let gain = 0;
    if (pts.length >= 3 && daysLeft != null && pts[pts.length - 1].x - pts[0].x >= 7) {
      const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
      const my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const den = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
      const slope = den ? pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / den : 0;
      gain = Math.max(-1, Math.min(3, slope * daysLeft * 0.5));
    }
    const ys = recent.map((p) => p.y);
    const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sd = ys.length > 1 ? Math.sqrt(ys.reduce((a, y) => a + (y - mean) ** 2, 0) / (ys.length - 1)) : 1.5;
    const spread = Math.max(1, Math.round(sd));
    const projected = Math.round(clamp(level + gain));
    sections.push({ id: s.id, latest: pts[pts.length - 1].y, projected, low: clamp(projected - spread), high: clamp(projected + spread), n: pts.length });
  }
  const projected = sections.reduce((a, s) => a + s.projected, 0);
  const spread = Math.max(3, Math.round(Math.sqrt(sections.reduce((a, s) => a + ((s.high - s.low) / 2) ** 2, 0))));
  return {
    sections,
    total: { projected, low: Math.max(472, projected - spread), high: Math.min(528, projected + spread) },
    exams: rows.length,
    aamc: rows.filter((r) => Number(r.aamc)).length,
    daysLeft,
  };
}

export type Upside = { topic_id: string; name: string; section: SectionId; score: number; impact: number; why: string[] };

/**
 * Where the points are: topics ranked by how weak they are × how much room their
 * section has left (132 − projected). Without a projection, weakness alone.
 */
export function pointsAvailable(weak: TopicWeakness[], proj: Projection | null, limit = 8): Upside[] {
  const room = (sec: SectionId) => {
    const p = proj?.sections.find((s) => s.id === sec);
    return p ? (SECTION_MAX - p.projected) / (SECTION_MAX - SECTION_MIN) : 0.5;
  };
  return weak
    .filter((w) => w.section !== "cars" && (w.confidence || w.answered || w.mistakes))
    .map((w) => ({ topic_id: w.topic_id, name: w.name, section: w.section, score: w.score, why: w.why, impact: (w.score - 1) * (0.3 + room(w.section)) }))
    .sort((a, b) => b.impact - a.impact)
    .slice(0, limit);
}
