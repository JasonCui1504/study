import type { Metadata } from "next";
import { all } from "../../../../lib/db";
import { gate } from "../../../../lib/gate";
import { MISSES } from "../../../../lib/own-cards";
import { STUBBORN } from "../../../../lib/stubborn";
import type { Rewritable } from "../../../components/RewriteCard";
import FlashcardTabs from "../../../components/FlashcardTabs";
import MineClient, { type OwnDeck, type Uncarded } from "./MineClient";

export const metadata: Metadata = { title: "My cards" };
export const dynamic = "force-dynamic";

export default async function MinePage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const settings = await gate("flashcards");
  const { new: start } = await searchParams;
  const [decks, stubborn, uncarded] = await Promise.all([
    all<OwnDeck>(
      `SELECT d.id, d.name, d.suspended, COUNT(c.id) AS total, COALESCE(SUM(c.suspended = 0 AND (c.state = 0 OR c.due <= ?)), 0) AS ready
       FROM decks d LEFT JOIN cards c ON c.deck_id = d.id WHERE d.own = 1 GROUP BY d.id ORDER BY d.name`,
      [new Date().toISOString()]
    ),
    all<Rewritable & { deck_name: string; misses: number }>(
      `SELECT * FROM (SELECT c.id, c.kind, c.front, c.back, c.extra, c.cloze_index, d.name AS deck_name, ${MISSES} AS misses
         FROM cards c JOIN decks d ON d.id = c.deck_id WHERE c.suspended = 0 AND d.suspended = 0 AND c.reps > 0)
       WHERE misses >= ? ORDER BY misses DESC, id LIMIT 30`,
      [STUBBORN]
    ),
    settings.features.mistakes
      ? all<Uncarded>("SELECT id, date, source, section, topic_id, reason, question, takeaway, images FROM mistakes WHERE card_id IS NULL ORDER BY date DESC, id DESC LIMIT 30")
      : [],
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <FlashcardTabs />
      <MineClient decks={decks} stubborn={stubborn} uncarded={uncarded} mistakesOn={settings.features.mistakes} start={start ?? ""} />
    </div>
  );
}
