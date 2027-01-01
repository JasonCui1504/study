import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { all, one } from "../../../../lib/db";
import { deckSources } from "../../../../lib/decks";
import DeckClient, { type DeckCard } from "./DeckClient";
import { gate } from "../../../../lib/gate";

export const metadata: Metadata = { title: "Deck" };
export const dynamic = "force-dynamic";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  await gate("flashcards");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const deck = await one<{ id: number; name: string; section: string; description: string; topic_id: string; suspended: number }>("SELECT id, name, section, description, topic_id, suspended FROM decks WHERE id = ?", [id]);
  if (!deck) notFound();
  const [cards, decks, sources] = await Promise.all([
    all<DeckCard>("SELECT * FROM cards WHERE deck_id = ? ORDER BY id DESC", [id]),
    all<{ id: number; name: string }>("SELECT id, name FROM decks ORDER BY name"),
    deckSources(id),
  ]);
  return <DeckClient deck={deck} cards={cards} decks={decks} sources={sources.get(id) ?? []} now={new Date().toISOString()} />;
}
