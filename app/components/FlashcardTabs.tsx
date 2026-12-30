"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFeatures } from "./AppConfig";

/** Review and Decks are one "Flashcards" area; this switches between them. */
export default function FlashcardTabs() {
  const path = usePathname();
  const features = useFeatures();
  const tab = (href: string, label: string) => {
    const active = path.startsWith(href) && !(href === "/decks" && path === "/decks/mine");
    return (
      <Link
        href={href}
        className={`rounded px-3 py-1 text-sm transition-colors ${active ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}
      >
        {label}
      </Link>
    );
  };
  return (
    <div className="mb-5 flex flex-wrap items-center gap-1">
      {tab("/review", "Review")}
      {tab("/decks", "Decks")}
      {tab("/decks/mine", "My cards")}
      {tab("/offline", "Offline")}
      {features.phone && (
      <Link href="/m" className="ml-auto text-xs text-faint hover:text-prose" title="A phone-sized review screen; add it to your home screen">
        📱 Phone view
      </Link>
      )}
    </div>
  );
}
