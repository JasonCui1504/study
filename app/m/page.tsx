import { studyDecks } from "../../lib/decks";
import MobileReview from "./MobileReview";

export const dynamic = "force-dynamic";

export default async function PhoneReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const decks = await studyDecks(q.deck);
  return <MobileReview decks={decks} initial={{ mode: q.mode ?? "due", deck: q.deck ?? "", section: q.section ?? "", topic: q.topic ?? "" }} />;
}
