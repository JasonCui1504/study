import type { Metadata } from "next";
import { all } from "../../../../lib/db";
import BankClient, { type BankQuestion } from "./BankClient";
import { gate } from "../../../../lib/gate";

export const metadata: Metadata = { title: "Question bank" };
export const dynamic = "force-dynamic";

export default async function QuestionBankPage() {
  await gate("qbank");
  const rows = await all<Omit<BankQuestion, "choices"> & { choices: string }>(
    `SELECT q.*, (SELECT COUNT(*) FROM question_attempts a WHERE a.question_id = q.id) AS attempts,
       (SELECT a.correct FROM question_attempts a WHERE a.question_id = q.id ORDER BY a.id DESC LIMIT 1) AS last_correct
     FROM questions q ORDER BY q.id DESC LIMIT 2000`
  );
  return <BankClient questions={rows.map((r) => ({ ...r, attempts: Number(r.attempts), choices: JSON.parse(r.choices) as string[] }))} />;
}
