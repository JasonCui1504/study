"use client";

import Link from "next/link";
import { useState } from "react";
import { parseQuestions } from "../../../../lib/question-parse";
import PracticeTabs from "../../../components/PracticeTabs";
import QuestionEditor, { cleanDraft, draftProblems, emptyDraft, type QuestionDraft } from "../../../components/QuestionEditor";
import SectionSelect from "../../../components/SectionSelect";
import TopicSelect from "../../../components/TopicSelect";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, panelCls, quietBtnCls } from "../../../ui";

// Bring practice questions in from the web: fetch a page (or paste what you
// copied), find the questions in it, check and fix each one, then save.

type Item = { key: number; draft: QuestionDraft; include: boolean };

const EXAMPLE = `Passage I (optional)
Text of the passage…

1. Which of the following increases Km?
A. A competitive inhibitor
B. A noncompetitive inhibitor
C. More enzyme
D. Higher temperature
Answer: A
Explanation: Competitive inhibitors raise the apparent Km; Vmax is unchanged.`;

export default function ImportClient() {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [fetched, setFetched] = useState(false);
  const [defaults, setDefaults] = useState({ source: "", source_url: "", section: "", topic_id: "" });
  const [leadingPassage, setLeadingPassage] = useState(true);
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number | null>(null);

  async function fetchPage() {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ title: string; text: string; url: string }>("questions/fetch", "POST", { url: url.trim() });
      setText(r.text);
      setFetched(true);
      setLeadingPassage(false);
      let host = "";
      try {
        host = new URL(r.url).hostname.replace(/^www\./, "");
      } catch {}
      setDefaults((d) => ({ ...d, source: d.source || r.title.slice(0, 80) || host, source_url: r.url }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  function find() {
    setError("");
    setSaved(null);
    const parsed = parseQuestions(text, { leadingPassage });
    if (!parsed.length) {
      setError("No questions found. Check that each one starts with a number (1., 2., …) and choices with letters (A., B., …).");
      return;
    }
    setItems(
      parsed.map((p, i) => ({
        key: i,
        include: !!p.stem,
        draft: emptyDraft({
          ...defaults,
          passage: p.passage,
          stem: p.stem,
          choices: p.choices,
          answer: p.answer,
          explanation: p.explanation,
        }),
      }))
    );
  }

  async function save() {
    if (!items) return;
    const chosen = items.filter((i) => i.include);
    if (!chosen.length) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ ids: number[] }>("questions", "POST", { questions: chosen.map((i) => cleanDraft(i.draft)) });
      setSaved(r.ids.length);
      setItems(null);
      setText("");
      setUrl("");
      setFetched(false);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  // Changing a default updates every question that still had the old value.
  function setDefault<K extends keyof typeof defaults>(k: K, v: string) {
    const old = defaults[k];
    const next = { ...defaults, [k]: v, ...(k === "section" ? { topic_id: "" } : {}) };
    setDefaults(next);
    if (items)
      setItems(
        items.map((i) =>
          i.draft[k] === old ? { ...i, draft: { ...i.draft, [k]: v, ...(k === "section" && i.draft.topic_id === defaults.topic_id ? { topic_id: "" } : {}) } } : i
        )
      );
  }

  const included = items?.filter((i) => i.include) ?? [];
  const flagged = included.filter((i) => draftProblems(i.draft).length).length;

  return (
    <div>
      <PracticeTabs />
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <Link href="/practice/questions" className={ghostCls}>
            ← Question bank
          </Link>
          <h1 className="mt-1 text-xl font-medium text-prose">Import questions</h1>
          <p className="text-sm text-faint">From a web page, a PDF, or anything you can copy. You check every question before it&apos;s saved.</p>
        </div>

        {saved != null && (
          <div className="rounded border border-accent/50 bg-accent-dim/40 p-3 text-sm text-subtle">
            Saved {saved} {saved === 1 ? "question" : "questions"}.{" "}
            <Link href="/practice/run?mode=unseen" className="underline hover:text-prose">
              Practice them now
            </Link>{" "}
            or import more.
          </div>
        )}

        {!items && (
          <>
            <section className={panelCls}>
              <h2 className={labelCls}>1 · Get the questions</h2>
              <div className="mt-2 flex gap-2">
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && url.trim() && fetchPage()}
                  placeholder="https://… a page with practice questions"
                  inputMode="url"
                  className={`${inputCls} min-w-0 flex-1`}
                />
                <button onClick={fetchPage} disabled={busy || !url.trim()} className={quietBtnCls}>
                  {busy ? "Fetching…" : "Fetch page"}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-faint">
                Works for public pages. Question banks behind a login (UWorld, AAMC) can&apos;t be fetched: select the questions in your browser, copy,
                and paste below.
              </p>
              <textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (!e.target.value) setFetched(false);
                }}
                rows={12}
                placeholder={`…or paste questions here. For example:\n\n${EXAMPLE}`}
                className={`${inputCls} mt-3 w-full font-mono text-xs leading-relaxed`}
              />
              {fetched && <p className="mt-1 text-[11px] text-[#e7a46b]">Fetched pages include menus and other clutter. Delete what isn&apos;t a question, or just uncheck stray results in the next step.</p>}
              <details className="mt-2 text-xs text-faint">
                <summary className="cursor-pointer hover:text-prose">What formats work?</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Numbered questions (1. / 1) / Question 1) with lettered choices (A. / A) / (A)), even all on one line.</li>
                  <li>The answer as “Answer: B”, “Correct answer: (B)”, “The answer is B”, a * before the right choice or ✓ after it, or an “Answer key” at the end (1. B 2. D …).</li>
                  <li>“Explanation:” / “Solution:”, or any text after the answer line.</li>
                  <li>“Passage I” headers start a passage shared by the questions after it.</li>
                  <li>CSV/TSV with a header row (question, A, B, C, D, answer, explanation), or JSON.</li>
                </ul>
              </details>
            </section>

            <section className={panelCls}>
              <h2 className={labelCls}>2 · Apply to all</h2>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input value={defaults.source} onChange={(e) => setDefault("source", e.target.value)} placeholder="Source name" className={inputCls} />
                <input value={defaults.source_url} onChange={(e) => setDefault("source_url", e.target.value)} placeholder="Link" className={inputCls} />
                <SectionSelect value={defaults.section} onChange={(v) => setDefault("section", v)} emptyLabel="Section…" />
                <TopicSelect value={defaults.topic_id} onChange={(v) => setDefault("topic_id", v)} section={defaults.section || undefined} placeholder="Topic…" />
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-subtle">
                <input type="checkbox" checked={leadingPassage} onChange={(e) => setLeadingPassage(e.target.checked)} className="accent-[#4a7c59]" />
                Text before the first question is a passage
              </label>
            </section>

            {error && <p className="text-sm text-red-400">{error}</p>}
            <button onClick={find} disabled={!text.trim()} className={btnCls}>
              Find questions →
            </button>
          </>
        )}

        {items && (
          <>
            <div className={`${panelCls} sticky top-[7.5rem] z-10 flex flex-wrap items-center gap-2 xl:top-20`}>
              <span className="mr-auto text-sm text-subtle">
                {items.length} found · {included.length} to save
                {flagged > 0 && <span className="text-[#e7a46b]"> · {flagged} need a look</span>}
              </span>
              <button onClick={() => setItems(null)} className={quietBtnCls}>
                ← Back
              </button>
              <button onClick={save} disabled={busy || !included.length} className={btnCls}>
                {busy ? "Saving…" : `Save ${included.length}`}
              </button>
            </div>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <ol className="space-y-3">
              {items.map((it, n) => {
                const problems = draftProblems(it.draft);
                return (
                  <li key={it.key} className={`${panelCls} ${it.include ? "" : "opacity-50"}`}>
                    <div className="mb-3 flex items-center gap-3">
                      <label className="flex items-center gap-2 text-sm text-prose">
                        <input
                          type="checkbox"
                          checked={it.include}
                          onChange={(e) => setItems(items.map((x) => (x.key === it.key ? { ...x, include: e.target.checked } : x)))}
                          className="accent-[#4a7c59]"
                        />
                        Question {n + 1}
                      </label>
                      {problems.length > 0 && <span className="text-xs text-[#e7a46b]">⚠ {problems.join(" · ")}</span>}
                    </div>
                    {it.include && (
                      <QuestionEditor compact value={it.draft} onChange={(d) => setItems(items.map((x) => (x.key === it.key ? { ...x, draft: d } : x)))} />
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
