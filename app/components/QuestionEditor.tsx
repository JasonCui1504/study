"use client";

import { useState } from "react";
import { render } from "../../lib/markup";
import PictureText from "./PictureText";
import SectionSelect from "./SectionSelect";
import TopicSelect from "./TopicSelect";
import { ghostCls, inputCls, labelCls, quietBtnCls } from "../ui";

export type QuestionDraft = {
  source: string;
  source_url: string;
  section: string;
  topic_id: string;
  passage: string;
  stem: string;
  choices: string[];
  answer: number | null;
  explanation: string;
  tags: string;
};

export const emptyDraft = (d: Partial<QuestionDraft> = {}): QuestionDraft => ({
  source: "",
  source_url: "",
  section: "",
  topic_id: "",
  passage: "",
  stem: "",
  choices: ["", "", "", ""],
  answer: null,
  explanation: "",
  tags: "",
  ...d,
});

export const LETTERS = "ABCDEFGHIJ";
/** Choice text when A–D are part of the screenshot. */
const IN_PICTURE = "(in the picture)";

/** Problems that would make the question unusable or confusing, shown before saving. */
export function draftProblems(d: QuestionDraft): string[] {
  const out: string[] = [];
  const filled = d.choices.filter((c) => c.trim());
  if (!d.stem.trim()) out.push("No question text");
  if (filled.length === 1) out.push("Only one answer choice");
  if (filled.length >= 2 && (d.answer == null || !d.choices[d.answer]?.trim())) out.push("No correct answer marked");
  if (d.choices.some((c, i) => !c.trim() && d.choices.slice(i + 1).some((x) => x.trim()))) out.push("A blank choice in the middle");
  return out;
}

/** For saving: blank choices dropped, the answer index moved to match. */
export function cleanDraft(d: QuestionDraft) {
  const kept = d.choices.map((c, i) => ({ c: c.trim(), i })).filter((x) => x.c);
  const answer = kept.findIndex((x) => x.i === d.answer);
  return { ...d, choices: kept.map((x) => x.c), answer: answer === -1 ? null : answer };
}

/**
 * Edits one question: passage, question text, choices with the right one
 * marked, explanation and tags. "Preview" shows it as it will look when
 * practising (the same markup as flashcards: **bold**, x^{2}, H_{2}O, images).
 */
export default function QuestionEditor({ value, onChange, compact = false }: { value: QuestionDraft; onChange: (d: QuestionDraft) => void; compact?: boolean }) {
  const [preview, setPreview] = useState(false);
  const [showPassage, setShowPassage] = useState(!!value.passage);
  const set = (patch: Partial<QuestionDraft>) => onChange({ ...value, ...patch });
  const setChoice = (i: number, v: string) => set({ choices: value.choices.map((c, j) => (j === i ? v : c)) });
  const removeChoice = (i: number) =>
    set({
      choices: value.choices.filter((_, j) => j !== i),
      answer: value.answer == null ? null : value.answer === i ? null : value.answer > i ? value.answer - 1 : value.answer,
    });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setPreview(false)} className={`text-xs ${!preview ? "text-prose" : "text-faint hover:text-prose"}`}>
          Edit
        </button>
        <button type="button" onClick={() => setPreview(true)} className={`text-xs ${preview ? "text-prose" : "text-faint hover:text-prose"}`}>
          Preview
        </button>
      </div>

      {preview ? (
        <QuestionPreview d={value} />
      ) : (
        <>
          {!compact && (
            <div className="grid grid-cols-2 gap-2">
              <input value={value.source} onChange={(e) => set({ source: e.target.value })} placeholder="Source (e.g. Khan Academy)" className={inputCls} />
              <input value={value.source_url} onChange={(e) => set({ source_url: e.target.value })} placeholder="Link (optional)" className={inputCls} />
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <SectionSelect value={value.section} onChange={(v) => set({ section: v, topic_id: "" })} emptyLabel="Section…" />
            <TopicSelect value={value.topic_id} onChange={(v) => set({ topic_id: v })} section={value.section || undefined} placeholder="Topic…" />
          </div>

          {showPassage || value.passage ? (
            <div>
              <span className={labelCls}>Passage (shared by the questions on it)</span>
              <PictureText label="Passage" value={value.passage} onChange={(v) => set({ passage: v })} rows={4} className="mt-1" />
            </div>
          ) : (
            <button type="button" onClick={() => setShowPassage(true)} className={ghostCls}>
              + Add a passage
            </button>
          )}

          <div>
            <span className={labelCls}>Question · type it, or paste a screenshot</span>
            <PictureText label="Question" value={value.stem} onChange={(v) => set({ stem: v })} rows={3} className="mt-1" />
            {/!\[/.test(value.stem) && value.choices.length > 0 && value.choices.every((c) => !c.trim()) && (
              <button type="button" onClick={() => set({ choices: value.choices.map(() => IN_PICTURE) })} className={`${quietBtnCls} mt-2`}>
                The choices are in the picture
              </button>
            )}
          </div>

          <fieldset>
            <legend className={labelCls}>Choices · pick the right one</legend>
            <div className="mt-1 space-y-1.5">
              {value.choices.map((c, i) => (
                <div key={i} className="flex items-start gap-2">
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5 pt-1.5 text-sm text-subtle" title="Correct answer">
                    <input type="radio" checked={value.answer === i} onChange={() => set({ answer: i })} className="accent-[#4a7c59]" />
                    {LETTERS[i]}
                  </label>
                  <PictureText label={`Choice ${LETTERS[i]}`} value={c} onChange={(v) => setChoice(i, v)} rows={1} className={`min-h-[34px] resize-y ${value.answer === i ? "border-accent" : ""}`} />
                  <button type="button" onClick={() => removeChoice(i)} className="pt-1.5 text-faint hover:text-red-400" aria-label={`Remove choice ${LETTERS[i]}`}>
                    ×
                  </button>
                </div>
              ))}
            </div>
            {value.choices.length < 10 && (
              <button type="button" onClick={() => set({ choices: [...value.choices, ""] })} className={`${ghostCls} mt-1.5`}>
                + Choice
              </button>
            )}
            {!value.choices.length && <p className="mt-1 text-[11px] text-faint">No choices: you&apos;ll grade yourself after seeing the explanation.</p>}
          </fieldset>

          <div>
            <span className={labelCls}>Explanation</span>
            <PictureText label="Explanation" value={value.explanation} onChange={(v) => set({ explanation: v })} rows={3} className="mt-1" />
          </div>
          {!compact && <input value={value.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="Tags (optional)" className={`${inputCls} w-full`} />}
        </>
      )}
    </div>
  );
}

export function QuestionPreview({ d }: { d: QuestionDraft }) {
  return (
    <div className="space-y-3 rounded border border-line bg-canvas p-3">
      {d.passage && <div className="card-body max-h-48 overflow-y-auto border-b border-line pb-3 text-sm text-subtle" dangerouslySetInnerHTML={{ __html: render(d.passage) }} />}
      <div className="card-body text-sm text-prose" dangerouslySetInnerHTML={{ __html: render(d.stem || "(no question text)") }} />
      <ol className="space-y-1">
        {d.choices.map((c, i) =>
          c.trim() ? (
            <li key={i} className={`flex gap-2 rounded px-2 py-1 text-sm ${d.answer === i ? "bg-accent-dim text-prose" : "text-subtle"}`}>
              <span className="shrink-0">{LETTERS[i]}.</span>
              <span className="card-body" dangerouslySetInnerHTML={{ __html: render(c) }} />
            </li>
          ) : null
        )}
      </ol>
      {d.explanation && <div className="card-body border-t border-line pt-2 text-xs text-faint" dangerouslySetInnerHTML={{ __html: render(d.explanation) }} />}
    </div>
  );
}
