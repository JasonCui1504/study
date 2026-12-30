"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { emptyFact, factCard, type Fact } from "../../lib/fact";
import { MISTAKE_REASONS } from "../../lib/mistake-reasons";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../ui";
import FactInput from "./FactInput";
import Modal from "./Modal";
import { localToday } from "./QuickForms";
import SectionSelect from "./SectionSelect";
import { ShotPicker } from "./Shots";
import TopicSelect from "./TopicSelect";

const LAST = "study:quick-card";

export type QuickCardInitial = {
  mistake_id?: number;
  date?: string;
  source?: string;
  section?: string;
  topic_id?: string | null;
  reason?: string;
  question?: string;
  images?: string;
  exam_id?: number | null;
  question_id?: number | null;
  fact?: string;
};

function lastUsed(): { source?: string; section?: string } {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * The under-a-minute form for your own cards. "missed": a question you got
 * wrong (screenshot or text) goes in the mistake log, with one fact as its
 * card. "weak": just the fact.
 */
export default function QuickCard({ kind, initial = {}, onClose, onSaved }: { kind: "missed" | "weak"; initial?: QuickCardInitial; onClose: () => void; onSaved?: () => void }) {
  const router = useRouter();
  const missed = kind === "missed";
  const [mistakeId, setMistakeId] = useState(initial.mistake_id ?? null);
  const [fact, setFact] = useState<Fact>({ ...emptyFact, text: initial.fact ?? "" });
  const [images, setImages] = useState(initial.images ? initial.images.split(" ") : []);
  const [f, setF] = useState(() => {
    const last = initial.source == null && initial.section == null ? lastUsed() : {};
    return {
      source: initial.source ?? last.source ?? "",
      section: initial.section ?? last.section ?? "",
      topic_id: initial.topic_id ?? "",
      reason: initial.reason ?? "content",
      question: initial.question ?? "",
    };
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(0);

  const card = factCard(fact);
  // Text written but nothing hidden (or no answer): don't drop it silently.
  const unfinished = !card && !!(fact.text.trim() || fact.answer.trim());
  const ready = !unfinished && !uploading && (card ? true : missed && !mistakeId && !!(images.length || f.question.trim()));

  async function save(another: boolean) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ mistake_id: number | null }>("capture", "POST", {
        kind,
        ...f,
        ...card,
        images,
        date: initial.date || localToday(),
        exam_id: initial.exam_id,
        question_id: initial.question_id,
        mistake_id: mistakeId,
      });
      try {
        if (!initial.mistake_id && !initial.question_id) localStorage.setItem(LAST, JSON.stringify({ source: f.source, section: f.section }));
      } catch {
        // ignore
      }
      onSaved?.();
      router.refresh();
      if (!another) return onClose();
      // The next fact is about the same question.
      setMistakeId(r.mistake_id);
      setFact({ ...emptyFact, mode: fact.mode });
      setSaved((n) => n + 1);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const title = !missed ? "New weak-spot card" : initial.mistake_id ? "Make a flashcard" : "Missed question";
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy) void save(false);
        }}
      >
        {missed && !mistakeId && (
          <div className="space-y-2">
            <ShotPicker images={images} onChange={setImages} onBusy={setUploading} />
            <textarea
              value={f.question}
              onChange={(e) => setF({ ...f, question: e.target.value })}
              rows={2}
              aria-label="Question text"
              placeholder={images.length ? "Notes on the question (optional)" : "Or paste the question's text"}
              className={`${inputCls} w-full max-sm:text-base`}
            />
          </div>
        )}
        {missed && !!mistakeId && (f.question || images.length > 0) && (
          <p className="line-clamp-3 rounded bg-lift px-3 py-2 text-xs whitespace-pre-wrap text-subtle">{f.question || "From your screenshot."}</p>
        )}

        <FactInput key={saved} fact={fact} onChange={setFact} optional={missed && !mistakeId} autoFocus={!missed || !!mistakeId} />
        {!missed && <ShotPicker images={images} onChange={setImages} onBusy={setUploading} />}

        {!mistakeId && (
          <div className="grid grid-cols-2 gap-2">
            {missed && (
              <>
                <label>
                  <span className={labelCls}>From</span>
                  <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="e.g. FL2 C/P Q14" className={`${inputCls} mt-1 w-full max-sm:text-base`} />
                </label>
                <label>
                  <span className={labelCls}>Why you missed it</span>
                  <select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={`${inputCls} mt-1 w-full`}>
                    {MISTAKE_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <SectionSelect value={f.section} onChange={(v) => setF({ ...f, section: v, topic_id: "" })} emptyLabel="Section…" className="w-full min-w-0" />
            <TopicSelect value={f.topic_id} onChange={(v) => setF({ ...f, topic_id: v })} section={f.section || undefined} className="w-full min-w-0" placeholder="Topic (optional)" />
          </div>
        )}

        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!ready || busy} className={btnCls}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => save(true)} disabled={!card || busy || uploading} className={quietBtnCls}>
            Save &amp; add another
          </button>
          <span className="text-xs text-faint" role="status">
            {unfinished ? (fact.mode === "blank" ? "Tap a word to hide." : "Needs a question and an answer.") : saved > 0 ? `✓ ${saved} saved` : ""}
          </span>
        </div>
      </form>
    </Modal>
  );
}
