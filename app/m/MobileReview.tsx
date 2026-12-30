"use client";

import Link from "next/link";
import { useState } from "react";
import { render, renderCloze } from "../../lib/markup";
import { STUBBORN } from "../../lib/stubborn";
import { topic } from "../../lib/outline";
import { SECTIONS } from "../../lib/sections";
import RewriteCard from "../components/RewriteCard";
import { PUSH_HELP, usePush } from "../components/usePush";
import { GRADES, MODES, useReview, type Grade, type QCard } from "../components/useReview";

// Flashcard review laid out for a phone held in one hand: the card fills the
// screen and scrolls on its own if it's long; tapping it shows the answer; the
// grade buttons sit at the bottom where a thumb reaches them, above the home
// indicator. Inputs use 16px text so iOS doesn't zoom in on focus.

const selectCls = "w-full rounded-lg border border-line bg-canvas px-3 py-3 text-base text-prose outline-none focus:border-accent";

export default function MobileReview({
  decks,
  initial,
}: {
  decks: { id: number; name: string }[];
  initial: { mode: string; deck: string; section: string; topic: string };
}) {
  const r = useReview(initial);
  const [options, setOptions] = useState(false);
  const [rewriting, setRewriting] = useState<QCard | null>(null);
  const push = usePush();
  const { current, shown } = r;

  const front = current ? (current.kind === "cloze" ? renderCloze(current.front, current.cloze_index, shown) : render(current.front)) : "";
  const back = current?.back ? render(current.back) : "";
  const t = topic(current?.topic_id);
  const deckName = decks.find((d) => String(d.id) === r.deck)?.name;

  function grade(g: Grade) {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(8);
    r.grade(g);
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-canvas pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      {/* Top bar */}
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
        <Link href="/" className="-ml-2 px-2 py-2 text-sm text-faint active:text-prose" aria-label="Back to the full site">
          ‹ Home
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-medium text-prose">{deckName ?? "All decks"}</p>
          <p className="text-[11px] leading-tight text-faint tabular-nums">
            {r.loading ? "Loading…" : `${r.remaining} left · ${r.done} done${r.mode === "cram" ? " · cram" : r.mode === "struggling" ? " · struggling" : ""}`}
          </p>
        </div>
        <button onClick={() => setOptions(true)} className="-mr-2 px-2 py-2 text-sm text-faint active:text-prose" aria-label="Choose deck and mode">
          Decks
        </button>
      </div>

      {r.error && <p className="shrink-0 px-4 pt-2 text-sm text-red-400">{r.error}</p>}

      {/* Card */}
      {r.loading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-faint">Loading cards…</div>
      ) : !current ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-lg text-prose">{r.done ? `Done! ${r.done} cards reviewed.` : "No cards to review here."}</p>
          <p className="mt-1 text-sm text-faint">{r.mode === "due" ? "Come back when more are due, or cram a deck." : "Try another deck."}</p>
          <div className="mt-6 flex gap-3">
            {r.canUndo && (
              <button onClick={r.undo} className="rounded-lg border border-line px-4 py-3 text-sm text-subtle active:bg-lift">
                Undo last
              </button>
            )}
            <button onClick={() => setOptions(true)} className="rounded-lg border border-accent bg-accent-dim px-4 py-3 text-sm text-prose active:bg-accent">
              Choose a deck
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => !shown && r.setShown(true)}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 [touch-action:manipulation]"
        >
          <div className="flex shrink-0 items-center gap-2 pt-3 text-[11px] text-faint">
            <span className="truncate">
              {current.deck_name}
              {t ? ` · ${t.name}` : ""}
            </span>
            {current.state === 0 && <span className="shrink-0 rounded bg-lift px-1.5 py-0.5 text-subtle">new</span>}
          </div>
          <div className="my-auto w-full py-6">
            <div className="card-body text-center text-[19px] text-prose" dangerouslySetInnerHTML={{ __html: front }} />
            {shown && (back || current.extra) && (
              <div className="animate-fade-up mt-6 border-t border-line pt-6 text-center">
                {back && <div className="card-body text-[18px] text-subtle" dangerouslySetInnerHTML={{ __html: back }} />}
                {current.extra && <div className="card-body mt-3 text-[15px] text-faint" dangerouslySetInnerHTML={{ __html: render(current.extra) }} />}
              </div>
            )}
            {shown && (
              <div className="mt-6 text-center">
                <button
                  onClick={() => setRewriting(current)}
                  className={`px-3 py-2 text-sm ${current.misses >= STUBBORN ? "rounded-lg border border-[#c98500]/60 text-prose" : "text-faint underline"}`}
                >
                  {current.misses >= STUBBORN ? `Missed ${current.misses}× — put it in my words` : "Rewrite in my words"}
                </button>
              </div>
            )}
            {!shown && <p className="mt-8 text-center text-xs text-faint">Tap the card to show the answer</p>}
          </div>
        </div>
      )}

      {/* Bottom controls */}
      {current && !r.loading && (
        <div className="shrink-0 border-t border-line bg-surface px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mb-2 flex justify-between px-1 text-xs text-faint">
            <button onClick={r.undo} disabled={!r.canUndo || r.busy} className="py-1.5 pr-3 active:text-prose disabled:opacity-30">
              ↶ Undo
            </button>
            <button onClick={() => r.toggle("flagged")} className={`py-1.5 px-3 ${current.flagged ? "text-[#c98500]" : "active:text-prose"}`}>
              {current.flagged ? "⚑ Flagged" : "⚐ Flag"}
            </button>
            <button
              onClick={() => confirm("Stop showing this card? You can unsuspend it from the deck page.") && r.toggle("suspended")}
              className="py-1.5 pl-3 active:text-prose"
            >
              Suspend
            </button>
          </div>
          {!shown ? (
            <button
              onClick={() => r.setShown(true)}
              className="h-14 w-full rounded-xl border border-accent bg-accent-dim text-base font-medium text-prose [touch-action:manipulation] active:bg-accent"
            >
              Show answer
            </button>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {GRADES.map((g) => (
                <button
                  key={g.r}
                  disabled={r.busy}
                  onClick={() => grade(g.r)}
                  className={`flex h-14 flex-col items-center justify-center rounded-xl border bg-canvas text-[15px] text-prose [touch-action:manipulation] disabled:opacity-50 ${g.cls}`}
                >
                  {g.label}
                  {r.mode !== "cram" && <span className="text-[11px] leading-tight text-faint">{current.previews[g.r]}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {rewriting && (
        <RewriteCard
          card={rewriting}
          onClose={() => setRewriting(null)}
          onSaved={() => {
            setRewriting(null);
            r.drop();
          }}
        />
      )}

      {/* Deck / mode sheet */}
      {options && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={() => setOptions(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-fade-up w-full rounded-t-2xl border-t border-line bg-surface px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            role="dialog"
            aria-label="Choose deck and mode"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
            <label className="block">
              <span className="text-[11px] uppercase tracking-widest text-faint">Deck</span>
              <select value={r.deck} onChange={(e) => r.setDeck(e.target.value)} className={`${selectCls} mt-1`}>
                <option value="">All decks</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block">
              <span className="text-[11px] uppercase tracking-widest text-faint">Section</span>
              <select value={r.section} onChange={(e) => r.setSection(e.target.value)} className={`${selectCls} mt-1`}>
                <option value="">All sections</option>
                {SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.short}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => r.setMode(m.id)}
                  className={`rounded-lg border px-2 py-3 text-sm ${r.mode === m.id ? "border-accent bg-accent-dim text-prose" : "border-line text-subtle"}`}
                >
                  {m.label.replace(" (no scheduling)", "").replace(" cards", "")}
                </button>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <span className="text-[11px] uppercase tracking-widest text-faint">Notifications</span>
              {push.state === "on" ? (
                <div className="mt-1 flex items-center gap-3">
                  <span className="text-sm text-[#5fb877]">● On for this phone</span>
                  <button onClick={push.disable} disabled={push.busy} className="ml-auto rounded-lg border border-line px-3 py-2 text-sm text-subtle">
                    Turn off
                  </button>
                </div>
              ) : push.state === "off" ? (
                <button onClick={push.enable} disabled={push.busy} className="mt-1 h-12 w-full rounded-xl border border-accent bg-accent-dim text-base text-prose active:bg-accent">
                  {push.busy ? "Turning on…" : "🔔 Turn on notifications"}
                </button>
              ) : null}
              {PUSH_HELP[push.state] && <p className="mt-1 text-xs leading-snug text-faint">{PUSH_HELP[push.state]}</p>}
              {push.error && <p className="mt-1 text-xs text-red-400">{push.error}</p>}
              <Link href="/settings#notifications" className="mt-1 inline-block py-1 text-xs text-faint underline">
                Choose which reminders →
              </Link>
            </div>
            <Link href="/decks/mine?new=missed" className="mt-4 flex h-12 items-center justify-center rounded-xl border border-line text-base text-subtle active:bg-lift">
              + Add a missed question
            </Link>
            <Link href="/offline" className="mt-3 flex h-12 items-center justify-center rounded-xl border border-line text-base text-subtle active:bg-lift">
              ↓ Decks for offline use
            </Link>
            <button onClick={() => setOptions(false)} className="mt-4 h-12 w-full rounded-xl bg-lift text-base text-prose active:bg-line">
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
