import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { today } from "../../../lib/queries";
import { getSettings } from "../../../lib/settings";
import type { AamcMaterial } from "../../../lib/aamc";
import ExamsClient, { type Exam } from "./ExamsClient";

export const metadata: Metadata = { title: "Practice exams" };
export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const settings = await getSettings();
  const [exams, aamc, counts] = await Promise.all([
    all<Exam>("SELECT * FROM exams ORDER BY date, id"),
    all<AamcMaterial>("SELECT * FROM aamc_materials ORDER BY sort, id"),
    all<{ exam_id: number; n: number }>("SELECT exam_id, COUNT(*) AS n FROM mistakes WHERE exam_id IS NOT NULL GROUP BY exam_id"),
  ]);
  return (
    <ExamsClient
      exams={exams}
      aamc={aamc}
      mistakeCounts={Object.fromEntries(counts.map((c) => [c.exam_id, Number(c.n)]))}
      today={today(settings)}
    />
  );
}
