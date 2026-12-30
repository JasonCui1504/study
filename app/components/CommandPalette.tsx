"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TOPICS } from "../../lib/outline";
import { SHEETS } from "../../lib/reference";
import { sectionShort } from "../../lib/sections";
import { api, errMsg } from "../ui";
import AddCardDialog from "./AddCardDialog";
import { useAppConfig } from "./AppConfig";
import { CheckinDialog } from "./CheckinForm";
import { CarsForm, localToday, PracticeSetForm } from "./QuickForms";
import QuickCard from "./QuickCard";
import { startSession } from "./StudySession";

type Cmd = { id: string; label: string; hint?: string; group: string; run: () => void; keywords?: string };
type Form = "set" | "cars" | "mistake" | "weak" | "card" | "checkin" | null;

/**
 * ⌘K / Ctrl+K: jump to any page, topic or reference sheet, start or end the
 * timer, open a resource, or log a set / passage / mistake / card / check-in.
 */
export default function CommandPalette({ sessionOpen }: { sessionOpen: boolean }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("palette:open", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("palette:open", onOpen);
    };
  }, []);

  const close = () => setForm(null);
  return (
    <>
      {open && <Palette sessionOpen={sessionOpen} onClose={() => setOpen(false)} setForm={setForm} setError={setError} />}
      {error &&
        createPortal(
          <div className="fixed bottom-4 left-1/2 z-[80] -translate-x-1/2 rounded border border-red-400/40 bg-surface px-3 py-2 text-sm text-red-400" onClick={() => setError("")}>
            {error}
          </div>,
          document.body
        )}
      {form === "set" && <PracticeSetForm onClose={close} />}
      {form === "cars" && <CarsForm onClose={close} />}
      {form === "mistake" && <QuickCard kind="missed" onClose={close} />}
      {form === "weak" && <QuickCard kind="weak" onClose={close} />}
      {form === "card" && <AddCardDialog onClose={close} />}
      {form === "checkin" && <CheckinLoader onClose={close} />}
    </>
  );
}

/** The palette itself; mounted fresh each time it opens, so the search starts empty. */
function Palette({
  sessionOpen,
  onClose,
  setForm,
  setError,
}: {
  sessionOpen: boolean;
  onClose: () => void;
  setForm: (f: Form) => void;
  setError: (e: string) => void;
}) {
  const router = useRouter();
  const { features: f, links } = useAppConfig();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const cmds = useMemo(() => {
    const go = (href: string) => () => router.push(href);
    const out: Cmd[] = [];
    const add = (on: boolean, c: Cmd) => on && out.push(c);
    // Actions
    add(f.timer && !sessionOpen, {
      id: "start",
      group: "Actions",
      label: "Start studying",
      hint: "timer",
      run: () => startSession().then(() => router.refresh(), (err) => setError(errMsg(err))),
    });
    add(f.timer && sessionOpen, { id: "end", group: "Actions", label: "End study session", run: () => window.dispatchEvent(new Event("study:end")) });
    add(f.practice, { id: "set", group: "Log", label: "Log a question set", keywords: "uworld practice questions", run: () => setForm("set") });
    add(f.cars, { id: "cars", group: "Log", label: "Log a CARS passage", run: () => setForm("cars") });
    add(f.mistakes, { id: "mistake", group: "Log", label: "Add a missed question", keywords: "log a mistake wrong screenshot card", run: () => setForm("mistake") });
    add(f.flashcards, { id: "weak", group: "Log", label: "Add a weak-spot card", keywords: "concept own words flashcard", run: () => setForm("weak") });
    add(f.flashcards, { id: "card", group: "Log", label: "Add a flashcard", keywords: "card anki", run: () => setForm("card") });
    add(f.checkin, { id: "checkin", group: "Log", label: "Daily check-in", keywords: "sleep energy stress", run: () => setForm("checkin") });
    // Pages
    const pages: [boolean, string, string, string?][] = [
      [true, "Dashboard", "/"],
      [f.today, "Today", "/today", "command center next"],
      [f.today, "Wrap up the day", "/today/wrap", "evening end of day leftovers tomorrow check-in"],
      [f.flashcards, "Review flashcards", "/review", "cards"],
      [f.flashcards, "Decks", "/decks"],
      [f.flashcards, "My cards", "/decks/mine", "own weak spots failing leeches missed"],
      [f.practice, "Question log", "/practice"],
      [f.qbank, "Question bank", "/practice/questions"],
      [f.cars, "CARS log", "/practice/cars"],
      [f.weak, "Weak areas", "/weak"],
      [f.mistakes, "Mistake log", "/mistakes"],
      [f.mistakes && f.requiz, "Re-quiz mistakes", "/mistakes/quiz", "spaced"],
      [f.exams, "Exams", "/exams", "full-length scores projection"],
      [f.schedule, "Schedule", "/schedule", "plan calendar"],
      [f.books, "Books", "/books"],
      [f.outline, "Outline", "/outline", "confidence"],
      [f.notes, "Topic notes", "/topics"],
      [f.reference, "Reference sheets", "/reference", "equations formulas"],
      [f.stats, "Stats", "/stats"],
      [f.stats, "Study report", "/print/report", "report summary pdf weekly progress export"],
      [f.flashcards, "Offline decks", "/offline", "download without internet"],
      [true, "Settings", "/settings", "features targets"],
      [true, "Storage & limits", "/settings/storage", "space usage database images quota"],
    ];
    for (const [on, label, href, kw] of pages) add(on, { id: `p:${href}`, group: "Go to", label, keywords: kw, run: go(href) });
    if (f.reference) for (const s of SHEETS) out.push({ id: `r:${s.id}`, group: "Reference", label: s.title, run: go(`/reference?sheet=${s.id}`) });
    if (f.resources)
      for (const l of links) out.push({ id: `l:${l.url}`, group: "Resources", label: l.label, hint: "↗", run: () => window.open(l.url, "_blank", "noopener,noreferrer") });
    return out;
  }, [f, links, router, sessionOpen, setForm, setError]);

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (c: Cmd) => words.every((w) => `${c.label} ${c.keywords ?? ""} ${c.group}`.toLowerCase().includes(w));
    const base = cmds.filter(match);
    if (!words.length) return base;
    // Topics and reference lines only once you type, so the list stays short.
    const extra: Cmd[] = [];
    if (f.notes || f.outline)
      for (const t of TOPICS)
        if (words.every((w) => `${t.id} ${t.name}`.toLowerCase().includes(w)))
          extra.push({ id: `t:${t.id}`, group: "Topics", label: t.name, hint: sectionShort(t.section), run: () => router.push(f.notes ? `/topics/${t.id}` : `/outline#${t.id}`) });
    if (f.reference)
      extra.push({ id: "rsearch", group: "Reference", label: `Search reference for “${q.trim()}”`, run: () => router.push(`/reference?q=${encodeURIComponent(q.trim())}`) });
    return [...base, ...extra.slice(0, 12)];
  }, [cmds, q, f.notes, f.outline, f.reference, router]);

  useEffect(() => {
    list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  function run(c: Cmd | undefined) {
    if (!c) return;
    onClose();
    c.run();
  }

  return createPortal(
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-3 pt-[12vh] backdrop-blur-sm" onMouseDown={onClose}>
          <div className="animate-fade-up w-full max-w-lg overflow-hidden rounded-lg border border-line bg-surface shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSel(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSel((s) => Math.min(shown.length - 1, s + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSel((s) => Math.max(0, s - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  run(shown[sel]);
                } else if (e.key === "Escape") onClose();
              }}
              placeholder="Go to, log, or search topics…"
              className="w-full border-b border-line bg-transparent px-4 py-3 text-base text-prose outline-none placeholder:text-faint"
            />
            <ul ref={list} className="max-h-[55vh] overflow-y-auto py-1">
              {shown.map((c, i) => (
                <li key={c.id} data-i={i}>
                  {(i === 0 || shown[i - 1].group !== c.group) && <p className="px-4 pt-2 pb-1 text-[10px] uppercase tracking-widest text-faint">{c.group}</p>}
                  <button
                    onMouseMove={() => setSel(i)}
                    onClick={() => run(c)}
                    className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm ${i === sel ? "bg-lift text-prose" : "text-subtle"}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    {c.hint && <span className="shrink-0 text-xs text-faint">{c.hint}</span>}
                  </button>
                </li>
              ))}
              {!shown.length && <li className="px-4 py-3 text-sm text-faint">No matches.</li>}
            </ul>
            <p className="border-t border-line px-4 py-2 text-[11px] text-faint">↑↓ to move · Enter to run · Esc to close · ⌘K / Ctrl+K anywhere</p>
          </div>
        </div>,
    document.body
  );
}

/** Opens the check-in with today's saved answers, if any. */
function CheckinLoader({ onClose }: { onClose: () => void }) {
  const date = localToday();
  const [loaded, setLoaded] = useState<null | { checkins: import("../../lib/checkin").Checkin[] }>(null);
  useEffect(() => {
    api<{ checkins: import("../../lib/checkin").Checkin[] }>(`checkins?from=${date}&to=${date}`)
      .then(setLoaded)
      .catch(() => setLoaded({ checkins: [] }));
  }, [date]);
  if (!loaded) return null;
  return <CheckinDialog date={date} initial={loaded.checkins[0] ?? null} onClose={onClose} />;
}
