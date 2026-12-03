"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFeatures } from "./AppConfig";

const TABS = [
  { href: "/practice", label: "Question log", exact: true, f: "practice" as const },
  { href: "/practice/questions", label: "Question bank", also: ["/practice/import", "/practice/run"], f: "qbank" as const },
  { href: "/practice/cars", label: "CARS", f: "cars" as const },
  { href: "/weak", label: "Weak areas", f: "weak" as const },
];

/** Switches between the Practice pages. */
export default function PracticeTabs() {
  const path = usePathname();
  const features = useFeatures();
  return (
    <div className="scrollbar-none mb-5 flex gap-1 overflow-x-auto">
      {TABS.filter((t) => features[t.f]).map((t) => {
        const active = t.exact ? path === t.href : [t.href, ...(t.also ?? [])].some((h) => path.startsWith(h));
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`shrink-0 rounded px-3 py-1 text-sm transition-colors ${active ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
