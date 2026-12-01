import type { Metadata } from "next";
import { today } from "../../../../lib/queries";
import { getSettings } from "../../../../lib/settings";
import RunClient from "./RunClient";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

export default async function RunPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const settings = await getSettings();
  const params: Record<string, string> = {};
  for (const k of ["mode", "section", "topic", "source", "shuffle"]) if (q[k]) params[k] = q[k]!;
  return <RunClient params={params} today={today(settings)} />;
}
