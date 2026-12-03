import type { Metadata } from "next";
import { gate } from "../../../../lib/gate";
import { today } from "../../../../lib/queries";
import { dueMistakes } from "../../../../lib/requiz";
import QuizClient from "./QuizClient";

export const metadata: Metadata = { title: "Mistake re-quiz" };
export const dynamic = "force-dynamic";

export default async function MistakeQuizPage() {
  const settings = await gate("mistakes", "requiz");
  return <QuizClient items={await dueMistakes(today(settings))} />;
}
