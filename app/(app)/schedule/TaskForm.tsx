"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, defaultTitle, GENERAL_KINDS, kindFor, SCIENCE_KINDS } from "../../../lib/categories";
import { joinNotes, splitNotes } from "../../../lib/checklist";
import { KIND_LABELS, type TaskKind } from "../../../lib/planner";
import type { Task } from "../../../lib/queries";
import Modal from "../../components/Modal";
import TopicSelect from "../../components/TopicSelect";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../../ui";
import DurationInput from "../../components/DurationInput";
import TodoEditor from "../../components/TodoEditor";

const toTime = (m: number | null) => (m == null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const fromTime = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : null;
};

/**
 * Create (no `task.id`) or edit a schedule block. Pick what it's for (a section
 * or General), list what needs doing, and you're done; the title is optional
 * ("CARS block" if left empty), and type and topic sit under More options.
 */
export default function TaskForm({ task, onClose }: { task: Partial<Task> & { date: string }; onClose: () => void }) {
  const router = useRouter();
  const split = splitNotes(task.notes ?? "");
  const [f, setF] = useState({
    title: task.title ?? "",
    date: task.date,
    time: toTime(task.start_min ?? null),
    duration: task.duration_min ?? 60,
    kind: task.kind ?? "custom",
    section: task.section ?? "",
    topic_id: task.topic_id ?? "",
    todos: split.todos.length ? split.todos : [{ text: "", done: false }],
    note: split.note,
    done: !!task.done,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fallback = defaultTitle(f.section, f.kind);
  const heading = `${task.id ? "Edit" : "New"} ${fallback.endsWith("block") ? fallback : `${fallback} block`}`;
  const science = !!f.section && f.section !== "cars";
  // A block made by the planner can have a type the menu doesn't offer; keep it as an option.
  const kinds = !science ? [] : SCIENCE_KINDS.some((k) => k.kind === f.kind) ? SCIENCE_KINDS : [...SCIENCE_KINDS, { kind: f.kind as TaskKind, label: KIND_LABELS[f.kind as TaskKind] ?? f.kind }];

  function pick(section: string) {
    setF((x) => ({ ...x, section, kind: kindFor(section, x.kind), topic_id: section === x.section ? x.topic_id : "" }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      title: f.title.trim() || fallback,
      date: f.date,
      start_min: f.time ? fromTime(f.time) : null,
      duration_min: f.duration,
      kind: f.kind,
      section: f.section,
      topic_id: f.topic_id || null,
      notes: joinNotes(f.todos, f.note),
      done: f.done,
    };
    try {
      if (task.id) await api(`tasks/${task.id}`, "PATCH", payload);
      else await api("tasks", "POST", payload);
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  const chip = (on: boolean) =>
    `flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${on ? "border-accent bg-accent-dim/60 text-prose" : "border-line text-subtle hover:border-faint hover:text-prose"}`;

  return (
    <Modal title={heading} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <span className={labelCls}>For</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button key={c.id || "general"} type="button" onClick={() => pick(c.id)} aria-pressed={f.section === c.id} className={chip(f.section === c.id)}>
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                {c.label}
              </button>
            ))}
          </div>
          {!f.section && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {GENERAL_KINDS.map((k) => (
                <button key={k.kind} type="button" onClick={() => setF({ ...f, kind: k.kind })} aria-pressed={f.kind === k.kind} className={`${chip(f.kind === k.kind)} py-0.5 text-xs`}>
                  {k.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={`${fallback} (or name it)`} className={`${inputCls} w-full`} aria-label="Title" />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label>
            <span className={labelCls}>Date</span>
            <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Start</span>
            <input type="time" step={900} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <div className="col-span-2 sm:col-span-1">
            <span className={labelCls}>Length</span>
            <DurationInput minutes={f.duration} onChange={(v) => setF((x) => ({ ...x, duration: v }))} className="mt-1" />
          </div>
        </div>

        <div>
          <span className={labelCls}>To do</span>
          <div className="mt-1">
            <TodoEditor todos={f.todos} onChange={(todos) => setF((x) => ({ ...x, todos }))} />
          </div>
        </div>

        <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={2} placeholder="Notes (optional)" className={`${inputCls} w-full`} aria-label="Notes" />

        {f.section && (
          <details className="group" open={!!f.topic_id || (science && f.kind !== "content")}>
            <summary className="cursor-pointer list-none text-xs text-faint hover:text-prose">
              <span className="inline-block transition-transform group-open:rotate-90">›</span> More options
            </summary>
            <div className={`mt-2 grid gap-2 ${science ? "grid-cols-2" : ""}`}>
              {science && (
                <label>
                  <span className={labelCls}>Type</span>
                  <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`${inputCls} mt-1 w-full`}>
                    {kinds.map((k) => (
                      <option key={k.kind} value={k.kind}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                <span className={labelCls}>Topic</span>
                <TopicSelect value={f.topic_id} onChange={(v) => setF({ ...f, topic_id: v })} section={f.section} className="mt-1 w-full" />
              </label>
            </div>
          </details>
        )}

        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center gap-3">
          <button disabled={busy} className={btnCls}>
            Save
          </button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
          {task.id && (
            <label className="flex items-center gap-1.5 text-sm text-subtle">
              <input type="checkbox" checked={f.done} onChange={(e) => setF({ ...f, done: e.target.checked })} className="accent-[#4a7c59]" />
              Done
            </label>
          )}
          {task.id && (
            <button
              type="button"
              onClick={async () => {
                if (!confirm("Delete this block?")) return;
                await api(`tasks/${task.id}`, "DELETE");
                onClose();
                router.refresh();
              }}
              className="ml-auto text-xs text-faint hover:text-red-400"
            >
              Delete
            </button>
          )}
        </div>
        {task.id && task.auto ? <p className="text-[11px] text-faint">Made by the automatic planner. Editing it keeps it when the plan is rebuilt.</p> : null}
      </form>
    </Modal>
  );
}
