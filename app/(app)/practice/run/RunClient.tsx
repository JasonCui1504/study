"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MISTAKE_REASONS } from "../../../../lib/mistake-reasons";
import { plain, render } from "../../../../lib/markup";
import { topic } from "../../../../lib/outline";
import { sectionShort } from "../../../../lib/sections";
import Modal from "../../../components/Modal";
import { LETTERS } from "../../../components/QuestionEditor";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, quietBtnCls } from "../../../ui";

type Q = {
  id: number;
  source: string;
  source_url: string;
  section: string;
  topic_id: string | null;
  passage: string;
  stem: string;
  choices: string[];
  answer: number | null;
  explanation: string;
};

const MODE_LABEL: Record<string, string> = { unseen: "New questions", missed: "Missed last time", all: "All questions" };

export default function RunClient({ params, today }: { params: Record<string, string>; today: string }) {
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [result, setResult] = useState<{ correct: boolean } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ right: 0, done: 0, seconds: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [logging, setLogging] = useState(false);
  const [logged, setLogged] = useState<Set<number>>(new Set());
  const [passageOpen, setPassageOpen] = useState(true);
  const started = useRef(0);

  useEffect(() => {
    api<{ questions: Q[] }>(`questions?${new URLSearchParams({ limit: "50", ...params })}`)
      .then((r) => {
        setQuestions(r.questions);
        started.current = Date.now();
      })
      .catch((err) => setError(errMsg(err)));
  }, [params]);

  const q = questions?.[i];
  const hasChoices = !!q && q.choices.length >= 2 && q.answer != null;
  const answered = result != null;

  async function submit(correctSelf?: boolean) {
    if (!q || busy) return;
    setBusy(true);
    setError("");
    const seconds = Math.round((Date.now() - started.current) / 1000);
    try {
      const r = await api<{ correct: boolean }>(`questions/${q.id}/attempt`, "POST", { chosen, correct: correctSelf, seconds });
      setResult(r);
      setRevealed(true);
      setScore((s) => ({ right: s.right + (r.correct ? 1 : 0), done: s.done + 1, seconds: s.seconds + seconds }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  function next() {
    const nq = questions?.[i + 1];
    setI(i + 1);
    setChosen(null);
    setResult(null);
    setRevealed(false);
    // Keep the passage open when the next question shares it.
    if (nq && nq.passage !== q?.passage) setPassageOpen(true);
    started.current = Date.now();
    window.scrollTo({ top: 0 });
  }

  // Keyboard: A–J or 1–9 pick a choice, Enter checks / goes on.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select") || logging) return;
      if (!q) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (answered) next();
        else if (hasChoices && chosen != null) submit();
        return;
      }
      if (answered || !hasChoices) return;
      const k = e.key.toUpperCase();
      const idx = /^[1-9]$/.test(k) ? Number(k) - 1 : LETTERS.indexOf(k);
      if (idx >= 0 && idx < q.choices.length) setChosen(idx);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (error && !questions) return <p className="py-16 text-center text-sm text-red-400">{error}</p>;
  if (!questions) return <p className="py-16 text-center text-sm text-faint">Loading questions…</p>;

  const header = (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
      <Link href="/practice/questions" className={ghostCls}>
        ← Question bank
      </Link>
      <span>{MODE_LABEL[params.mode ?? "unseen"] ?? "Questions"}</span>
      {questions.length > 0 && (
        <span className="ml-auto tabular-nums">
          {Math.min(i + 1, questions.length)} / {questions.length} · {score.right}/{score.done} right
        </span>
      )}
    </div>
  );

  if (!q) {
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <div className="rounded-lg border border-line bg-surface px-6 py-14 text-center">
          {score.done ? (
            <>
              <p className="text-lg text-prose">
                {score.right}/{score.done} right · {Math.round((score.right / score.done) * 100)}%
              </p>
              <p className="mt-1 text-sm text-faint">About {Math.round(score.seconds / score.done)}s per question. It all counts toward your accuracy and weak areas.</p>
            </>
          ) : (
            <p className="text-lg text-prose">No questions here.</p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/practice/questions" className={quietBtnCls}>
              Back to the bank
            </Link>
            <Link href="/practice/import" className={quietBtnCls}>
              Import more
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const t = topic(q.topic_id);
  return (
    <div className="mx-auto max-w-2xl">
      {header}
      <div className="mb-2 flex flex-wrap gap-x-3 text-[11px] text-faint">
        <span>{sectionShort(q.section)}</span>
        {t && <span>{t.name}</span>}
        {q.source && <span>{q.source}</span>}
      </div>

      {q.passage && (
        <div className="mb-3 rounded-lg border border-line bg-surface">
          <button onClick={() => setPassageOpen(!passageOpen)} className="flex w-full items-center px-4 py-2 text-left text-xs text-faint hover:text-prose">
            Passage <span className="ml-auto">{passageOpen ? "hide ▴" : "show ▾"}</span>
          </button>
          {passageOpen && (
            <div className="card-body max-h-[45vh] overflow-y-auto border-t border-line px-4 py-3 text-[15px] text-subtle" dangerouslySetInnerHTML={{ __html: render(q.passage) }} />
          )}
        </div>
      )}

      <div className="rounded-lg border border-line bg-surface p-4 sm:p-5">
        <div className="card-body text-base text-prose" dangerouslySetInnerHTML={{ __html: render(q.stem) }} />
        {hasChoices ? (
          <ol className="mt-4 space-y-2">
            {q.choices.map((c, idx) => {
              const isAnswer = answered && idx === q.answer;
              const isWrongPick = answered && idx === chosen && idx !== q.answer;
              return (
                <li key={idx}>
                  <button
                    disabled={answered}
                    onClick={() => setChosen(idx)}
                    className={`flex w-full gap-3 rounded-lg border px-3 py-2.5 text-left text-[15px] transition-colors ${
                      isAnswer
                        ? "border-[#4a7c59] bg-accent-dim text-prose"
                        : isWrongPick
                          ? "border-[#d95926]/70 bg-[#d95926]/15 text-prose"
                          : chosen === idx
                            ? "border-accent bg-lift text-prose"
                            : "border-line text-subtle hover:border-faint"
                    }`}
                  >
                    <span className="shrink-0 font-medium">{LETTERS[idx]}</span>
                    <span className="card-body min-w-0" dangerouslySetInnerHTML={{ __html: render(c) }} />
                    {isAnswer && <span className="ml-auto shrink-0">✓</span>}
                    {isWrongPick && <span className="ml-auto shrink-0">✗</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          q.choices.length > 0 && (
            <ol className="mt-4 space-y-1 text-[15px] text-subtle">
              {q.choices.map((c, idx) => (
                <li key={idx} className="flex gap-3">
                  <span>{LETTERS[idx]}.</span>
                  <span className="card-body" dangerouslySetInnerHTML={{ __html: render(c) }} />
                </li>
              ))}
            </ol>
          )
        )}

        {revealed && (
          <div className="animate-fade-up mt-4 border-t border-line pt-4">
            {answered && <p className={`mb-2 text-sm font-medium ${result.correct ? "text-[#7fd49a]" : "text-[#e7a46b]"}`}>{result.correct ? "Correct" : "Not quite"}</p>}
            {q.explanation ? (
              <div className="card-body text-sm text-subtle" dangerouslySetInnerHTML={{ __html: render(q.explanation) }} />
            ) : (
              <p className="text-sm text-faint">No explanation saved{q.source_url ? "; " : "."}{q.source_url && <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-prose">see the source</a>}</p>
            )}
          </div>
        )}
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!answered ? (
          hasChoices ? (
            <button onClick={() => submit()} disabled={chosen == null || busy} className={`${btnCls} min-w-32 py-2.5`}>
              Check
            </button>
          ) : !revealed ? (
            <button onClick={() => setRevealed(true)} className={`${btnCls} min-w-32 py-2.5`}>
              Show answer
            </button>
          ) : (
            <>
              <span className="text-sm text-subtle">Did you get it?</span>
              <button onClick={() => submit(true)} disabled={busy} className={quietBtnCls}>
                Got it
              </button>
              <button onClick={() => submit(false)} disabled={busy} className={quietBtnCls}>
                Missed it
              </button>
            </>
          )
        ) : (
          <>
            <button onClick={next} className={`${btnCls} min-w-32 py-2.5`}>
              {i + 1 < questions.length ? "Next →" : "Finish"}
            </button>
            {logged.has(q.id) ? (
              <span className="text-xs text-[#7fd49a]">✓ in mistake log</span>
            ) : (
              <button onClick={() => setLogging(true)} className={quietBtnCls}>
                Log as mistake
              </button>
            )}
          </>
        )}
        <span className="ml-auto hidden text-[11px] text-faint sm:inline">A–D to pick · Enter to check / next</span>
      </div>

      {logging && (
        <LogMistake
          q={q}
          chosen={chosen}
          correct={!!result?.correct}
          today={today}
          onClose={(ok) => {
            setLogging(false);
            if (ok) setLogged(new Set(logged).add(q.id));
          }}
        />
      )}
    </div>
  );
}

function LogMistake({ q, chosen, correct, today, onClose }: { q: Q; chosen: number | null; correct: boolean; today: string; onClose: (saved: boolean) => void }) {
  const pickLine =
    chosen != null && q.answer != null ? `\nPicked ${LETTERS[chosen]}; answer ${LETTERS[q.answer]}: ${plain(q.choices[q.answer] ?? "")}` : "";
  const [f, setF] = useState({ reason: correct ? "guess" : "content", takeaway: "", question: `${plain(q.stem)}${pickLine}` });
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("mistakes", "POST", { date: today, source: q.source, section: q.section, topic_id: q.topic_id, question_id: q.id, ...f });
      onClose(true);
    } catch (err) {
      setError(errMsg(err));
    }
  }
  return (
    <Modal title="Log as mistake" onClose={() => onClose(false)}>
      <form onSubmit={save} className="space-y-3">
        <select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={`${inputCls} w-full`}>
          {MISTAKE_REASONS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
        <label className="block">
          <span className={labelCls}>The question</span>
          <textarea value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} rows={3} className={`${inputCls} mt-1 w-full`} />
        </label>
        <label className="block">
          <span className={labelCls}>Takeaway: what to remember next time</span>
          <textarea autoFocus value={f.takeaway} onChange={(e) => setF({ ...f, takeaway: e.target.value })} rows={2} className={`${inputCls} mt-1 w-full`} />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button className={btnCls}>Save</button>
          <button type="button" onClick={() => onClose(false)} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
