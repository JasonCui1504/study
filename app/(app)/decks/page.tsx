import type { Metadata } from "next";
import Link from "next/link";
import { deckSummaries } from "../../../lib/decks";
import { gate } from "../../../lib/gate";
import FlashcardTabs from "../../components/FlashcardTabs";
import DeckList from "./DeckList";
import ImportAnki from "./ImportAnki";

export const metadata: Metadata = { title: "Decks" };
export const dynamic = "force-dynamic";

export default async function DecksPage({ searchParams }: { searchParams: Promise<{ anki?: string }> }) {
  await gate("flashcards");
  const { anki } = await searchParams;
  const decks = await deckSummaries();
  return (
    <div>
      <FlashcardTabs />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-xl font-medium text-prose">Decks</h1>
          <Link href="/review" className="rounded border border-accent bg-accent-dim px-3 py-1.5 text-sm text-prose hover:bg-accent">
            Review all due
          </Link>
          {decks.length > 0 && <ImportAnki decks={decks.map((d) => ({ id: d.id, name: d.name }))} startOpen={anki === "1"} />}
        </div>
        <DeckList decks={decks} />
        {decks.length === 0 && <ImportAnki decks={[]} startOpen />}
      </div>
    </div>
  );
}
