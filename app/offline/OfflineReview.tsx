"use client";

import { useEffect } from "react";
import { gradeOffline, offlineQueue, undoOffline } from "../../lib/offline";
import { render, renderCloze } from "../../lib/markup";
import { GRADES, MODES, useReview, type Grade, type ReviewSource } from "../components/useReview";
import { ghostCls, inputCls, quietBtnCls } from "../ui";

/** Reads cards from, and grades them on, this device. */
const DEVICE: ReviewSource = {
  load: ({ mode, deck }) => offlineQueue(mode, deck),
  grade: gradeOffline,
  undo: undoOffline,
};

export default function OfflineReview({ deck, name, onExit }: { deck: string; name: string; onExit: () => void }) {
  const r = useReview({ mode: "due", deck, section: "", topic: "" }, DEVICE);
  const { current, shown } = r;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if ((e.key === " " || e.key === "Enter") && current && !shown) {
        e.preventDefault();
        r.setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) r.grade(Number(e.key) as Grade);
      else if (e.key === " " && shown) {
        e.preventDefault();
        r.grade(3);
      } else if (e.key.toLowerCase() === "z") r.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const front = current ? (current.kind === "cloze" ? renderCloze(current.front, current.cloze_index, shown) : render(current.front)) : "";
  return (
    <div className="phone-shell">
      <div className="mb-3 flex items-center gap-3">
        <button onClick={onExit} className={`${ghostCls} py-2 text-sm`}>
          ‹ Decks
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-sm font-medium text-prose">{name}</p>
        <select value={r.mode} onChange={(e) => r.setMode(e.target.value)} className={`${inputCls} max-w-[8.5rem] max-sm:text-base`} aria-label="Mode">
          {MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      {r.error && <p className="mb-3 text-sm text-red-400">{r.error}</p>}
      {r.loading ? (
        <p className="py-16 text-center text-sm text-faint">Loading cards…</p>
      ) : !current ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-16 text-center">
          <p className="text-lg text-prose">{r.done ? `Done! ${r.done} cards reviewed.` : "No cards to review here."}</p>
          <p className="mt-1 text-sm text-faint">{r.mode === "due" ? "Come back when more are due, or cram a deck." : "Try another deck."}</p>
          <div className="mt-4 flex justify-center gap-3">
            {r.canUndo && (
              <button onClick={r.undo} className={quietBtnCls}>
                Undo last
              </button>
            )}
            <button onClick={onExit} className={quietBtnCls}>
              Back to decks
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-3 text-xs text-faint">
            <span className="tabular-nums">
              {r.remaining} left · {r.done} done
            </span>
            {current.state === 0 && <span>new</span>}
            <button onClick={r.undo} disabled={!r.canUndo || r.busy} className="ml-auto py-1.5 pl-3 hover:text-prose disabled:opacity-30">
              ↶ Undo
            </button>
          </div>
          <div onClick={() => !shown && r.setShown(true)} className="min-h-[45dvh] rounded-lg border border-line bg-surface">
            <div className="card-body px-5 py-8 text-center text-lg text-prose sm:px-10" dangerouslySetInnerHTML={{ __html: front }} />
            {shown && (current.back || current.extra) && (
              <div className="animate-fade-up border-t border-line px-5 py-6 text-center sm:px-10">
                {current.back && <div className="card-body text-lg text-subtle" dangerouslySetInnerHTML={{ __html: render(current.back) }} />}
                {current.extra && <div className="card-body mt-3 text-sm text-faint" dangerouslySetInnerHTML={{ __html: render(current.extra) }} />}
              </div>
            )}
          </div>
          <div className="sticky bottom-0 bg-canvas pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {!shown ? (
              <button onClick={() => r.setShown(true)} className="h-14 w-full rounded-xl border border-accent bg-accent-dim text-base text-prose active:bg-accent">
                Show answer
              </button>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {GRADES.map((g) => (
                  <button key={g.r} disabled={r.busy} onClick={() => r.grade(g.r)} className={`flex h-14 flex-col items-center justify-center rounded-xl border bg-surface text-[15px] text-prose [touch-action:manipulation] ${g.cls}`}>
                    {g.label}
                    {r.mode !== "cram" && <span className="text-[11px] leading-tight text-faint">{current.previews[g.r]}</span>}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 hidden text-center text-xs text-faint sm:block">Space to flip · 1–4 to grade · Z to undo</p>
          </div>
        </>
      )}
    </div>
  );
}
