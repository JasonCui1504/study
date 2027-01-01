"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api } from "../ui";
import type { Features } from "../../lib/features";
import { useFeatures } from "./AppConfig";
import CommandPalette from "./CommandPalette";
import StudySession, { type OpenSession } from "./StudySession";

type NavLink = { href: string; label: string; also?: string[] };

/** The menu, with switched-off features left out. */
function navLinks(f: Features): NavLink[] {
  const practice = (["practice", "qbank", "cars", "weak"] as const).find((k) => f[k]);
  const practiceHref = { practice: "/practice", qbank: "/practice/questions", cars: "/practice/cars", weak: "/weak" };
  const links: (NavLink | false)[] = [
    { href: "/", label: "Dashboard" },
    f.today && { href: "/today", label: "Today" },
    f.flashcards && { href: "/review", label: "Flashcards", also: ["/decks"] },
    !!practice && { href: practiceHref[practice], label: "Practice", also: ["/practice", "/weak"] },
    f.mistakes && { href: "/mistakes", label: "Mistakes" },
    f.exams && { href: "/exams", label: "Exams" },
    f.schedule && { href: "/schedule", label: "Schedule" },
    f.books && { href: "/books", label: "Books" },
    f.outline ? { href: "/outline", label: "Outline", also: ["/topics"] } : f.notes && { href: "/topics", label: "Notes" },
    f.reference && { href: "/reference", label: "Reference" },
    f.stats && { href: "/stats", label: "Stats" },
  ];
  return links.filter((l): l is NavLink => !!l);
}

export default function Header({ open, timeZone }: { open: OpenSession | null; timeZone: string }) {
  const path = usePathname();
  const features = useFeatures();
  const router = useRouter();
  const LINKS = navLinks(features);

  // "Today" follows the browser's time zone, so keep the saved one in step.
  useEffect(() => {
    const check = () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (document.visibilityState !== "visible" || !tz || tz === timeZone) return;
      api("settings", "PATCH", { time_zone: tz })
        .then(() => router.refresh())
        .catch(() => {});
    };
    check();
    // Also when coming back to a tab left open while travelling.
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [timeZone, router]);

  async function signOut() {
    await api("auth", "DELETE");
    window.location.href = "/login";
  }

  const link = (l: NavLink) => {
    const active = l.href === "/" ? path === "/" : [l.href, ...(l.also ?? [])].some((h) => path.startsWith(h));
    return (
      <Link
        key={l.href}
        href={l.href}
        className={`group relative whitespace-nowrap text-sm tracking-wide transition-colors duration-200 ${active ? "text-accent" : "text-subtle hover:text-prose"}`}
      >
        {l.label}
        <span className={`absolute -bottom-1 left-0 h-px bg-accent transition-all duration-300 ${active ? "w-full" : "w-0 group-hover:w-full"}`} />
      </Link>
    );
  };

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-canvas/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center 2xl:max-w-[90rem] gap-5 px-4 sm:px-6">
        <Link href="/" className="whitespace-nowrap text-sm font-medium uppercase tracking-widest text-prose transition-colors duration-200 hover:text-accent">
          MCAT<span className="text-faint"> · Study</span>
        </Link>
        <nav className="hidden items-center gap-4 2xl:flex">{LINKS.map(link)}</nav>
        <div className="ml-auto flex items-center gap-4">
          {features.capture && (
            <button
              onClick={() => window.dispatchEvent(new Event("palette:open"))}
              className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm text-faint transition-colors hover:border-faint hover:text-prose"
              title="Quick capture: go anywhere or log something (⌘K / Ctrl+K)"
            >
              +<span className="hidden font-mono text-xs md:inline">⌘K</span>
            </button>
          )}
          {features.timer && <StudySession open={open} compact />}
          <Link href="/settings" className={`text-lg leading-none ${path.startsWith("/settings") ? "text-accent" : "text-faint hover:text-prose"}`} title="Settings">
            ⚙
          </Link>
          <button onClick={signOut} className="hidden whitespace-nowrap text-sm text-faint hover:text-prose sm:inline">
            Sign out
          </button>
        </div>
      </div>
      <div className="border-t border-line 2xl:hidden">
        <nav className="scrollbar-none mx-auto flex max-w-6xl gap-5 overflow-x-auto px-4 py-2.5 sm:px-6">{LINKS.map(link)}</nav>
      </div>
      {features.capture && <CommandPalette sessionOpen={!!open} />}
    </header>
  );
}
