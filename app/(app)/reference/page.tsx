import type { Metadata } from "next";
import { gate } from "../../../lib/gate";
import ReferenceClient from "./ReferenceClient";

export const metadata: Metadata = { title: "Reference sheets" };

export default async function ReferencePage({ searchParams }: { searchParams: Promise<{ sheet?: string; q?: string }> }) {
  const settings = await gate("reference");
  const { sheet, q } = await searchParams;
  return <ReferenceClient initialSheet={sheet ?? ""} initialQuery={q ?? ""} canCard={settings.features.flashcards} />;
}
