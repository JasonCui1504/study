import type { Metadata } from "next";
import { today } from "../../../../lib/queries";
import RunClient from "./RunClient";
import { gate } from "../../../../lib/gate";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

export default async function RunPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const settings = await gate("qbank");
  const params: Record<string, string> = {};
  for (const k of ["mode", "section", "topic", "source", "shuffle"]) if (q[k]) params[k] = q[k]!;
  return <RunClient params={params} today={today(settings)} />;
}
