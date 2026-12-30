"use client";

import { useEffect, useRef, useState } from "react";
import type { CardRow } from "../../lib/cards";
import { sendReviews, updateCopy } from "../../lib/offline";
import { api, errMsg } from "../ui";

// The review queue shared by the desktop Review page and the phone view (/m):
// loading cards, grading, learning steps that come back within the session,
// undo, flag and suspend. The views only differ in layout. Cards come from the
// server, or from this device on the /offline page (a different ReviewSource).

export type QCard = {
  id: number;
  kind: "basic" | "cloze";
  front: string;
  back: string;
  extra: string;
  cloze_index: number;
  topic_id: string | null;
  deck_name: string;
  state: number;
  flagged: number;
  /** Times it has been failed so far. */
  misses: number;
  previews: Record<1 | 2 | 3 | 4, string>;
};

export type Grade = 1 | 2 | 3 | 4;

export const GRADES = [
  { r: 1, label: "Again", cls: "border-[#d95926]/60 hover:bg-[#d95926]/20 active:bg-[#d95926]/30" },
  { r: 2, label: "Hard", cls: "border-[#c98500]/60 hover:bg-[#c98500]/20 active:bg-[#c98500]/30" },
  { r: 3, label: "Good", cls: "border-accent hover:bg-accent/30 active:bg-accent/40" },
  { r: 4, label: "Easy", cls: "border-[#3987e5]/60 hover:bg-[#3987e5]/20 active:bg-[#3987e5]/30" },
] as const;

export const MODES = [
  { id: "due", label: "Due today" },
  { id: "struggling", label: "Struggling cards" },
  { id: "cram", label: "Cram (no scheduling)" },
];

type Filters = { mode: string; deck: string; section: string; topic: string };

export type ReviewSource = {
  load: (f: Filters) => Promise<QCard[]>;
  grade: (cardId: number, rating: Grade, durationMs: number) => Promise<{ due: string; previews: QCard["previews"] }>;
  undo: (cardId: number) => Promise<unknown>;
};

const SERVER: ReviewSource = {
  async load({ mode, deck, section, topic }) {
    // Grades given offline go first, or those cards would come up again.
    await sendReviews().catch(() => {});
    const qs = new URLSearchParams({ mode, ...(deck && { deck }), ...(section && { section }), ...(topic && { topic }) });
    return (await api<{ cards: QCard[] }>(`review?${qs}`)).cards;
  },
  async grade(cardId, rating, durationMs) {
    const r = await api<{ due: string; previews: QCard["previews"]; prev_state: number; fsrs: Partial<CardRow> }>("review", "POST", { card_id: cardId, rating, duration_ms: durationMs });
    void updateCopy(cardId, r.fsrs, { state: r.prev_state, by: 1 });
    return r;
  },
  async undo(cardId) {
    const r = await api<{ prev: Partial<CardRow> }>("review/undo", "POST", { card_id: cardId });
    void updateCopy(cardId, r.prev, { state: r.prev.state ?? 0, by: -1 });
  },
};

// Cards graded into a short learning step come back in this session once due.
const RELEARN_WINDOW_MS = 20 * 60_000;

export function useReview(initial: Filters, source: ReviewSource = SERVER) {
  const [mode, setModeRaw] = useState(initial.mode);
  const [deck, setDeckRaw] = useState(initial.deck);
  const [section, setSectionRaw] = useState(initial.section);
  const [queue, setQueue] = useState<QCard[]>([]);
  const [learning, setLearning] = useState<{ card: QCard; due: number }[]>([]);
  const [current, setCurrent] = useState<QCard | null>(null);
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [history, setHistory] = useState<QCard[]>([]);
  const [error, setError] = useState("");
  const startedAt = useRef(0);

  // (Re)load the queue whenever the filters change; the setters below set `loading`.
  useEffect(() => {
    let cancelled = false;
    source
      .load({ mode, deck, section, topic: initial.topic })
      .then((cards) => {
        if (cancelled) return;
        setQueue(cards.slice(1));
        setCurrent(cards[0] ?? null);
        setLearning([]);
        setHistory([]);
        setDone(0);
        setShown(false);
        setError("");
        startedAt.current = Date.now();
      })
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [mode, deck, section, initial.topic, source]);

  const filter = (set: (v: string) => void) => (v: string) => {
    setLoading(true);
    set(v);
  };

  /** The next card: a learning card that has come due, else the queue, else the soonest learning card. */
  function advance(q: QCard[], l: { card: QCard; due: number }[]) {
    const now = Date.now();
    const sorted = [...l].sort((a, b) => a.due - b.due);
    let next: QCard | null = null;
    if (sorted.length && (sorted[0].due <= now || !q.length)) {
      next = sorted[0].card;
      sorted.shift();
    } else if (q.length) {
      next = q[0];
      q = q.slice(1);
    }
    setQueue(q);
    setLearning(sorted);
    setCurrent(next);
    setShown(false);
    startedAt.current = Date.now();
  }

  async function grade(r: Grade) {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    try {
      let l = learning;
      let q = queue;
      if (mode === "cram") {
        if (r === 1) q = [...q, current];
      } else {
        const res = await source.grade(current.id, r, Date.now() - startedAt.current);
        const due = Date.parse(res.due);
        if (due - Date.now() < RELEARN_WINDOW_MS) l = [...l, { card: { ...current, previews: res.previews, state: 1, misses: current.misses + (r === 1 ? 1 : 0) }, due }];
      }
      setHistory((h) => [...h, current]);
      setDone((d) => d + 1);
      advance(q, l);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    const last = history[history.length - 1];
    if (!last || busy) return;
    setBusy(true);
    try {
      if (mode !== "cram") await source.undo(last.id);
      setHistory((h) => h.slice(0, -1));
      setLearning((l) => l.filter((x) => x.card.id !== last.id));
      setQueue((q) => (current ? [current, ...q.filter((c) => c.id !== last.id)] : q.filter((c) => c.id !== last.id)));
      setCurrent(last);
      setShown(false);
      setDone((d) => Math.max(0, d - 1));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(field: "flagged" | "suspended") {
    if (!current) return;
    const value = field === "flagged" ? !current.flagged : true;
    try {
      await api(`cards/${current.id}`, "PATCH", { [field]: value });
      void updateCopy(current.id, { [field]: value ? 1 : 0 });
      if (field === "suspended") advance(queue, learning);
      else setCurrent({ ...current, flagged: value ? 1 : 0 });
    } catch (err) {
      setError(errMsg(err));
    }
  }

  /** Moves on without grading, dropping this card from the session (it was replaced). */
  function drop() {
    if (!current) return;
    const same = current.id;
    setHistory((h) => h.filter((c) => c.id !== same));
    advance(
      queue.filter((c) => c.id !== same),
      learning.filter((l) => l.card.id !== same)
    );
  }

  return {
    mode,
    deck,
    section,
    setMode: filter(setModeRaw),
    setDeck: filter(setDeckRaw),
    setSection: filter(setSectionRaw),
    current,
    shown,
    setShown,
    loading,
    busy,
    done,
    error,
    canUndo: history.length > 0,
    remaining: queue.length + learning.length + (current ? 1 : 0),
    grade,
    undo,
    toggle,
    drop,
  };
}
