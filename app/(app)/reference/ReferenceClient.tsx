"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SHEETS, type RefEntry } from "../../../lib/reference";
import { sectionColor } from "../../../lib/sections";
import AddCardDialog from "../../components/AddCardDialog";
import { inputCls, panelCls } from "../../ui";

/** The high-yield sheets: filter by sheet, search across all of them, turn any line into a card. */
export default function ReferenceClient({
  initialSheet,
  initialQuery,
  canCard,
  tex,
}: {
  initialSheet: string;
  initialQuery: string;
  canCard: boolean;
  /** KaTeX HTML for entries with a formula, keyed "sheet:term" (rendered on the server). */
  tex: Record<string, string>;
}) {
  const [sheet, setSheet] = useState(SHEETS.some((s) => s.id === initialSheet) ? initialSheet : "");
  const [q, setQ] = useState(initialQuery);
  const [card, setCard] = useState<RefEntry | null>(null);
  const [saved, setSaved] = useState(0);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return SHEETS.filter((s) => !sheet || s.id === sheet || words.length > 0)
      .map((s) => ({
        ...s,
        entries: s.entries.filter((e) => {
          const text = `${e.term} ${e.detail} ${e.note ?? ""}`.toLowerCase();
          return words.every((w) => text.includes(w));
        }),
      }))
      .filter((s) => s.entries.length);
  }, [sheet, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-medium text-prose">Reference sheets</h1>
          <p className="text-sm text-faint">High-yield equations, amino acids, hormones, psych/soc terms and lab techniques.{canCard && " + card turns a line into a flashcard."}</p>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all sheets…" className={`${inputCls} w-full sm:w-64`} autoFocus />
        <Link
          href={`/print/reference${sheet ? `?sheet=${sheet}` : ""}`}
          target="_blank"
          className="shrink-0 rounded border border-line px-3 py-1.5 text-sm text-subtle hover:border-accent hover:text-prose"
        >
          PDF {sheet ? "of this sheet" : "of all sheets"} ↗
        </Link>
      </div>
      <div className="scrollbar-none flex gap-1 overflow-x-auto">
        {[{ id: "", title: "All" }, ...SHEETS].map((s) => (
          <button
            key={s.id}
            onClick={() => setSheet(s.id)}
            className={`shrink-0 rounded px-3 py-1 text-sm ${sheet === s.id && !q ? "bg-lift text-prose" : "text-faint hover:text-prose"}`}
          >
            {s.title}
          </button>
        ))}
      </div>
      {saved > 0 && <p className="text-xs text-[#5fb877]">Added {saved} {saved === 1 ? "card" : "cards"} this visit.</p>}
      {shown.length === 0 && <p className="text-sm text-faint">Nothing matches “{q}”.</p>}
      {shown.map((s) => (
        <section key={s.id} className={panelCls}>
          <h2 className="mb-2 flex items-center gap-2 text-base font-medium text-prose">
            <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(s.section) }} />
            {s.title}
          </h2>
          <ul className="divide-y divide-line">
            {s.entries.map((e) => (
              <li key={e.term} className="flex items-start gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-prose">{e.term}</p>
                  {tex[`${s.id}:${e.term}`] ? (
                    <p className="ref-math overflow-x-auto py-0.5 text-subtle" title={e.detail} dangerouslySetInnerHTML={{ __html: tex[`${s.id}:${e.term}`] }} />
                  ) : (
                    <p className="text-sm text-subtle">{e.detail}</p>
                  )}
                  {e.note && <p className="text-xs text-faint">{e.note}</p>}
                </div>
                {canCard && (
                  <button onClick={() => setCard(e)} className="shrink-0 rounded border border-line px-2 py-1 text-xs text-faint hover:border-accent hover:text-prose">
                    + card
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {card && (
        <AddCardDialog
          front={card.term}
          back={card.note ? `${card.detail}\n\n${card.note}` : card.detail}
          tags="reference"
          onClose={() => setCard(null)}
          onSaved={() => setSaved((n) => n + 1)}
        />
      )}
    </div>
  );
}
