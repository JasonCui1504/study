"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { plain } from "../../../../lib/markup";
import { topic } from "../../../../lib/outline";
import { sectionColor, sectionShort } from "../../../../lib/sections";
import Modal from "../../../components/Modal";
import PracticeTabs from "../../../components/PracticeTabs";
import QuestionEditor, { cleanDraft, draftProblems, emptyDraft, type QuestionDraft } from "../../../components/QuestionEditor";
import SectionSelect from "../../../components/SectionSelect";
import TopicSelect from "../../../components/TopicSelect";
import { api, btnCls, errMsg, ghostCls, inputCls, panelCls, quietBtnCls } from "../../../ui";

export type BankQuestion = {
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
  tags: string;
  attempts: number;
  last_correct: number | null;
};

export default function BankClient({ questions }: { questions: BankQuestion[] }) {
  const [section, setSection] = useState("");
  const [topicId, setTopicId] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ id?: number; draft: QuestionDraft } | null>(null);

  const sources = useMemo(() => [...new Set(questions.map((q) => q.source).filter(Boolean))].sort(), [questions]);
  const shown = useMemo(() => {
    const s = search.toLowerCase();
    return questions.filter(
      (q) =>
        (!section || q.section === section) &&
        (!topicId || q.topic_id === topicId) &&
        (!source || q.source === source) &&
        (!s || `${q.stem} ${q.passage} ${q.choices.join(" ")} ${q.tags}`.toLowerCase().includes(s))
    );
  }, [questions, section, topicId, source, search]);
  const unseen = shown.filter((q) => !q.attempts).length;
  const missed = shown.filter((q) => q.last_correct === 0).length;
  const qs = new URLSearchParams({ ...(section && { section }), ...(topicId && { topic: topicId }), ...(source && { source }) });
  const run = (mode: string) => `/practice/run?${new URLSearchParams({ ...Object.fromEntries(qs), mode })}`;

  return (
    <div>
      <PracticeTabs />
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto">
            <h1 className="text-xl font-medium text-prose">Question bank</h1>
            <p className="text-sm text-faint">Questions you bring in from the web or type yourself. Answer them here and they count toward your accuracy.</p>
          </div>
          <Link href="/practice/import" className={btnCls}>
            Import from web
          </Link>
          <button onClick={() => setEditing({ draft: emptyDraft({ section, topic_id: topicId }) })} className={quietBtnCls}>
            + Write one
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className={`${inputCls} w-full sm:w-48`} />
          <SectionSelect value={section} onChange={(v) => (setSection(v), setTopicId(""))} emptyLabel="All sections" className="max-w-[10rem]" />
          <TopicSelect value={topicId} onChange={setTopicId} section={section || undefined} placeholder="All topics" className="max-w-[14rem]" />
          {sources.length > 0 && (
            <select value={source} onChange={(e) => setSource(e.target.value)} className={`${inputCls} max-w-[12rem]`}>
              <option value="">All sources</option>
              {sources.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </div>

        {shown.length > 0 && (
          <div className={`${panelCls} flex flex-wrap items-center gap-2`}>
            <span className="mr-auto text-sm text-subtle">
              {shown.length} questions · {unseen} new · {missed} missed last time
            </span>
            <Link href={run("unseen")} className={`${btnCls} ${unseen ? "" : "pointer-events-none opacity-50"}`}>
              Practice new ({unseen})
            </Link>
            <Link href={run("missed")} className={`${quietBtnCls} ${missed ? "" : "pointer-events-none opacity-50"}`}>
              Redo missed ({missed})
            </Link>
            <Link href={`${run("all")}&shuffle=1`} className={quietBtnCls}>
              Shuffle all
            </Link>
          </div>
        )}

        <ul className="space-y-2">
          {shown.slice(0, 300).map((q) => {
            const t = topic(q.topic_id);
            return (
              <li key={q.id} className="rounded-lg border border-line bg-surface p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(q.section) }} />
                    {sectionShort(q.section)}
                  </span>
                  {q.source &&
                    (q.source_url ? (
                      <a href={q.source_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-prose">
                        {q.source}
                      </a>
                    ) : (
                      <span>{q.source}</span>
                    ))}
                  {t && <span className="truncate">{t.name}</span>}
                  {q.passage && <span className="rounded bg-lift px-1.5 py-0.5">passage</span>}
                  <span className="ml-auto flex items-center gap-3">
                    {q.attempts ? (
                      <span className={q.last_correct ? "text-[#7fd49a]" : "text-[#e7a46b]"}>
                        {q.last_correct ? "✓" : "✗"} {q.attempts}×
                      </span>
                    ) : (
                      <span>new</span>
                    )}
                    <button
                      onClick={() =>
                        setEditing({
                          id: q.id,
                          draft: { ...emptyDraft(), ...q, topic_id: q.topic_id ?? "", choices: q.choices.length ? q.choices : [] },
                        })
                      }
                      className={ghostCls}
                    >
                      edit
                    </button>
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm text-prose">{plain(q.stem)}</p>
              </li>
            );
          })}
          {shown.length > 300 && <li className="text-center text-xs text-faint">Showing 300 of {shown.length}. Filter to narrow it down.</li>}
          {!shown.length && (
            <li className="rounded-lg border border-line bg-surface p-6 text-center text-sm text-faint">
              {questions.length ? (
                "No questions match."
              ) : (
                <>
                  No questions yet.{" "}
                  <Link href="/practice/import" className="underline hover:text-prose">
                    Import some from a web page
                  </Link>{" "}
                  or paste them in.
                </>
              )}
            </li>
          )}
        </ul>
      </div>

      {editing && <EditQuestion id={editing.id} initial={editing.draft} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditQuestion({ id, initial, onClose }: { id?: number; initial: QuestionDraft; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const problems = draftProblems(d);
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (id) await api(`questions/${id}`, "PATCH", cleanDraft(d));
      else await api("questions", "POST", cleanDraft(d));
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={id ? "Edit question" : "Write a question"} onClose={onClose}>
      <QuestionEditor value={d} onChange={setD} />
      {problems.length > 0 && <p className="mt-3 text-xs text-[#e7a46b]">⚠ {problems.join(" · ")}</p>}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <div className="mt-4 flex items-center gap-2">
        <button onClick={save} disabled={busy || !d.stem.trim()} className={btnCls}>
          Save
        </button>
        <button onClick={onClose} className={quietBtnCls}>
          Cancel
        </button>
        {id && (
          <button
            onClick={async () => {
              if (!confirm("Delete this question and its answer history?")) return;
              await api(`questions/${id}`, "DELETE");
              onClose();
              router.refresh();
            }}
            className={`${ghostCls} ml-auto hover:text-red-400`}
          >
            Delete
          </button>
        )}
      </div>
    </Modal>
  );
}
