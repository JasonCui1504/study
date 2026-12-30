"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { render, renderCloze } from "../../../lib/markup";
import { STUBBORN } from "../../../lib/stubborn";
import { topic } from "../../../lib/outline";
import RewriteCard from "../../components/RewriteCard";
import SectionSelect from "../../components/SectionSelect";
import { startSession } from "../../components/StudySession";
import FlashcardTabs from "../../components/FlashcardTabs";
import { GRADES, MODES, useReview, type Grade, type QCard } from "../../components/useReview";
import { ghostCls, inputCls, labelCls, quietBtnCls } from "../../ui";

export default function ReviewClient({
  decks,
  sessionOpen,
  initial,
}: {
  decks: { id: number; name: string }[];
  sessionOpen: boolean;
  initial: { mode: string; deck: string; section: string; topic: string };
}) {
  const router = useRouter();
  const { mode, deck, section, setMode, setDeck, setSection, current, shown, setShown, loading, busy, done, error, canUndo, remaining, grade, undo, toggle, drop } =
    useReview(initial);

  const [rewriting, setRewriting] = useState<QCard | null>(null);

  // Keyboard: space/enter shows the answer, 1–4 grade, z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (rewriting || (e.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      if ((e.key === " " || e.key === "Enter") && current && !shown) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) {
        grade(Number(e.key) as Grade);
      } else if (e.key === " " && shown) {
        e.preventDefault();
        grade(3);
      } else if (e.key === "z" || e.key === "Z") {
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A cloze reveals in place; a basic card shows its back below.
  const front = current ? (current.kind === "cloze" ? renderCloze(current.front, current.cloze_index, shown) : render(current.front)) : "";
  const back = current?.back ? render(current.back) : "";
  const t = topic(current?.topic_id);

  return (
    <div className="mx-auto max-w-3xl">
      <FlashcardTabs />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-medium text-prose">Review</h1>
        <select value={mode} onChange={(e) => setMode(e.target.value)} className={inputCls} aria-label="Mode">
          {MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <select value={deck} onChange={(e) => setDeck(e.target.value)} className={`${inputCls} max-w-[11rem]`} aria-label="Deck">
          <option value="">All decks</option>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <SectionSelect value={section} onChange={setSection} emptyLabel="All sections" className="max-w-[9rem]" />
      </div>

      {!sessionOpen && (
        <p className="mb-4 text-xs text-faint">
          Reviews aren&apos;t timed toward your study hours.{" "}
          <button
            className="underline hover:text-prose"
            onClick={async () => {
              await startSession({});
              router.refresh();
            }}
          >
            Start a study session
          </button>{" "}
          to count this time.
        </p>
      )}

      {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

      {loading ? (
        <p className="py-16 text-center text-sm text-faint">Loading cards…</p>
      ) : !current ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-16 text-center">
          <p className="text-lg text-prose">{done ? `Done! ${done} cards reviewed.` : "No cards to review here."}</p>
          <p className="mt-1 text-sm text-faint">
            {mode === "due" ? "Come back when more are due, or try Struggling or Cram mode." : "Try another deck or section."}
          </p>
          {canUndo && (
            <button onClick={undo} className={`${quietBtnCls} mt-4`}>
              Undo last
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-3 text-xs text-faint">
            <span>
              {remaining} left · {done} done
            </span>
            <span className="truncate">
              {current.deck_name}
              {t ? ` · ${t.id} ${t.name}` : ""}
              {current.state === 0 ? " · new" : ""}
            </span>
            <span className="ml-auto flex shrink-0 gap-2">
              <button
                onClick={() => toggle("flagged")}
                className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${current.flagged ? "border-[#c98500] text-[#c98500]" : "border-line hover:border-faint hover:text-prose"}`}
                title="Flag for editing"
              >
                {current.flagged ? "⚑ Flagged" : "⚐ Flag"}
              </button>
              <button onClick={() => toggle("suspended")} className="rounded-md border px-3 py-1.5 text-sm transition-colors border-line hover:border-faint hover:text-prose" title="Stop showing this card">
                ⊘ Suspend
              </button>
              {canUndo && (
                <button onClick={undo} className="rounded-md border px-3 py-1.5 text-sm transition-colors border-line hover:border-faint hover:text-prose" title="Undo (Z)">
                  ↶ Undo
                </button>
              )}
            </span>
          </div>
          <div className="flex min-h-[320px] flex-col rounded-lg border border-line bg-surface">
            <div className="card-body px-6 py-8 text-center text-lg text-prose sm:px-10" dangerouslySetInnerHTML={{ __html: front }} />
            {shown && (back || current.extra) && (
              <div className="animate-fade-up border-t border-line px-6 py-6 text-center sm:px-10">
                {back && <div className="card-body text-lg text-subtle" dangerouslySetInnerHTML={{ __html: back }} />}
                {current.extra && <div className="card-body mt-3 text-sm text-faint" dangerouslySetInnerHTML={{ __html: render(current.extra) }} />}
              </div>
            )}
          </div>
          <div className="mt-4 space-y-2">
            {!shown && (
              <button onClick={() => setShown(true)} className="w-full rounded-lg border border-accent bg-accent-dim py-3 text-sm text-prose hover:bg-accent">
                Show answer <span className="text-faint">(space)</span>
              </button>
            )}
            {/* The grade buttons stay on screen; they unlock once the answer is shown. */}
            <div className={`grid grid-cols-4 gap-2 transition-opacity ${shown ? "" : "opacity-40"}`}>
              {GRADES.map((g) => (
                <button
                  key={g.r}
                  disabled={busy || !shown}
                  onClick={() => grade(g.r)}
                  title={shown ? `${g.label} (${g.r})` : "Show the answer first"}
                  className={`rounded-lg border bg-surface py-4 text-base font-medium text-prose transition-colors disabled:cursor-not-allowed ${shown ? g.cls : "border-line"}`}
                >
                  {g.label}
                  <span className="block text-xs font-normal text-faint">
                    {!shown ? g.r : mode === "cram" ? g.r : `${current.previews[g.r]} · ${g.r}`}
                  </span>
                </button>
              ))}
            </div>
            {shown && (
              <div className="text-center">
                <button onClick={() => setRewriting(current)} className={current.misses >= STUBBORN ? "rounded border border-[#c98500]/60 px-3 py-1.5 text-sm text-prose hover:bg-[#c98500]/15" : ghostCls}>
                  {current.misses >= STUBBORN ? `Missed ${current.misses}× — put it in my words` : "Rewrite in my words"}
                </button>
              </div>
            )}
            {!shown && <p className="text-center text-xs text-faint">Think of the answer, show it, then grade how well you knew it.</p>}
          </div>
          <p className={`${labelCls} mt-4 text-center normal-case tracking-normal`}>Space to flip · 1–4 to grade · Z to undo</p>
        </>
      )}
      {rewriting && (
        <RewriteCard
          card={rewriting}
          onClose={() => setRewriting(null)}
          onSaved={() => {
            setRewriting(null);
            drop();
          }}
        />
      )}
    </div>
  );
}
