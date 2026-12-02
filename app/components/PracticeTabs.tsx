"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/practice", label: "Question log", exact: true },
  { href: "/practice/questions", label: "Question bank", also: ["/practice/import", "/practice/run"] },
  { href: "/practice/cars", label: "CARS" },
  { href: "/weak", label: "Weak areas" },
];

/** Switches between the Practice pages. */
export default function PracticeTabs() {
  const path = usePathname();
  return (
    <div className="scrollbar-none mb-5 flex gap-1 overflow-x-auto">
      {TABS.map((t) => {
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
