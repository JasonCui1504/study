import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { today } from "../../../lib/queries";
import type { AamcMaterial } from "../../../lib/aamc";
import ProjectionPanel from "../../components/ProjectionPanel";
import { pointsAvailable, projection } from "../../../lib/projection";
import { weakness } from "../../../lib/weakness";
import ExamsClient, { type Exam } from "./ExamsClient";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Practice exams" };
export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const settings = await gate("exams");
  const [exams, aamc, counts] = await Promise.all([
    all<Exam>("SELECT * FROM exams ORDER BY date, id"),
    all<AamcMaterial>("SELECT * FROM aamc_materials ORDER BY sort, id"),
    all<{ exam_id: number; n: number }>("SELECT exam_id, COUNT(*) AS n FROM mistakes WHERE exam_id IS NOT NULL GROUP BY exam_id"),
  ]);
  const t = today(settings);
  const proj = settings.features.projection ? await projection(t, settings.exam_date) : null;
  const upside = settings.features.projection ? pointsAvailable(await weakness(t), proj) : [];
  return (
    <ExamsClient
      projection={settings.features.projection ? <ProjectionPanel proj={proj} upside={upside} notesOn={settings.features.notes} /> : null}
      exams={exams}
      aamc={aamc}
      mistakeCounts={Object.fromEntries(counts.map((c) => [c.exam_id, Number(c.n)]))}
      today={today(settings)}
    />
  );
}
