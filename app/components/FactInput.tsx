"use client";

import { editText, LONG_FACT, words, type Fact } from "../../lib/fact";
import { inputCls, labelCls } from "../ui";

/** One fact: a sentence with tappable words to hide, or a one-line question and answer. */
export default function FactInput({ fact, onChange, optional, autoFocus }: { fact: Fact; onChange: (f: Fact) => void; optional?: boolean; autoFocus?: boolean }) {
  const blank = fact.mode === "blank";
  const raw = /\{\{c\d+::/.test(fact.text);
  const list = blank && !raw ? words(fact.text) : [];
  const toggle = (i: number) => onChange({ ...fact, hidden: fact.hidden.includes(i) ? fact.hidden.filter((x) => x !== i) : [...fact.hidden, i] });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${labelCls} mr-auto`}>One thing to remember{optional && " (or add it later)"}</span>
        <div className="flex rounded border border-line text-xs" role="group" aria-label="Card style">
          {(["blank", "qa"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={fact.mode === m} onClick={() => onChange({ ...fact, mode: m })} className={`px-2.5 py-1 ${fact.mode === m ? "bg-lift text-prose" : "text-faint hover:text-subtle"}`}>
              {m === "blank" ? "Fill in the blank" : "Q & A"}
            </button>
          ))}
        </div>
      </div>
      <textarea
        value={fact.text}
        onChange={(e) => onChange(editText(fact, e.target.value))}
        rows={2}
        autoFocus={autoFocus}
        aria-label={blank ? "The fact, as one sentence" : "Question"}
        placeholder={blank ? "One sentence in your own words" : "Question"}
        className={`${inputCls} w-full max-sm:text-base`}
      />
      {!blank && <input value={fact.answer} onChange={(e) => onChange({ ...fact, answer: e.target.value })} aria-label="Answer" placeholder="Answer" className={`${inputCls} w-full max-sm:text-base`} />}
      {list.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-faint">{fact.hidden.length ? "Hidden words are highlighted. Tap to change." : "Tap the word or words to hide."}</p>
          <div className="flex flex-wrap gap-1">
            {list.map((w, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={fact.hidden.includes(i)}
                onClick={() => toggle(i)}
                className={`rounded border px-2 py-1 text-sm ${fact.hidden.includes(i) ? "border-[#7cc4ff]/60 bg-[#7cc4ff]/15 text-[#7cc4ff]" : "border-line text-subtle hover:border-faint"}`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      )}
      {fact.text.length + fact.answer.length > LONG_FACT && <p className="text-xs text-[#e0a030]">That&apos;s long for one card. Short ones stick better: save one fact, then add another.</p>}
    </div>
  );
}
