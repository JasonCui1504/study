"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MISTAKE_REASONS } from "../../lib/mistake-reasons";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../ui";
import Modal from "./Modal";
import SectionSelect from "./SectionSelect";
import TopicSelect from "./TopicSelect";

// Small "log it and get back to work" forms for the ⌘K palette.

export const localToday = () => new Date().toLocaleDateString("en-CA");

function useSubmit(onClose: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [again, setAgain] = useState(false);
  async function submit(fn: () => Promise<unknown>, reset?: () => void) {
    setBusy(true);
    setError("");
    try {
      await fn();
      router.refresh();
      if (again && reset) reset();
      else onClose();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit, again, setAgain };
}

function Footer({ busy, error, label, onClose, again, setAgain }: { busy: boolean; error: string; label: string; onClose: () => void; again: boolean; setAgain: (v: boolean) => void }) {
  return (
    <>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex items-center gap-2 pt-1">
        <button type="submit" disabled={busy} className={btnCls}>
          {label}
        </button>
        <button type="button" onClick={onClose} className={quietBtnCls}>
          Cancel
        </button>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-faint">
          <input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="accent-[#4a7c59]" />
          Log another
        </label>
      </div>
    </>
  );
}

export function PracticeSetForm({ onClose }: { onClose: () => void }) {
  const s = useSubmit(onClose);
  const [f, setF] = useState({ source: "UWorld", section: "", topic_id: "", total: "", correct: "", minutes: "", notes: "" });
  return (
    <Modal title="Log a question set" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          s.submit(
            () => api("practice-sets", "POST", { ...f, date: localToday() }),
            () => setF({ ...f, total: "", correct: "", minutes: "", notes: "" })
          );
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={labelCls}>Source</span>
            <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Section</span>
            <SectionSelect value={f.section} onChange={(v) => setF({ ...f, section: v, topic_id: "" })} emptyLabel="Mixed" className="mt-1 w-full" />
          </label>
        </div>
        <label className="block">
          <span className={labelCls}>Topic (optional)</span>
          <TopicSelect value={f.topic_id} onChange={(v) => setF({ ...f, topic_id: v })} section={f.section || undefined} className="mt-1 w-full" />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className={labelCls}>Questions</span>
            <input type="number" min={1} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} className={`${inputCls} mt-1 w-full`} autoFocus />
          </label>
          <label>
            <span className={labelCls}>Correct</span>
            <input type="number" min={0} value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Minutes</span>
            <input type="number" min={0} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
        </div>
        <Footer {...s} label="Log set" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function CarsForm({ onClose }: { onClose: () => void }) {
  const s = useSubmit(onClose);
  const [f, setF] = useState({ source: "", title: "", discipline: "humanities", questions: "", correct: "", min: "", sec: "" });
  return (
    <Modal title="Log a CARS passage" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          s.submit(
            () => api("cars", "POST", { ...f, date: localToday() }),
            () => setF({ ...f, title: "", questions: "", correct: "", min: "", sec: "" })
          );
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={labelCls}>Source</span>
            <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={`${inputCls} mt-1 w-full`} placeholder="e.g. Jack Westin" />
          </label>
          <label>
            <span className={labelCls}>Discipline</span>
            <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} className={`${inputCls} mt-1 w-full`}>
              <option value="humanities">Humanities</option>
              <option value="social_sciences">Social sciences</option>
            </select>
          </label>
        </div>
        <label className="block">
          <span className={labelCls}>Title (optional)</span>
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={`${inputCls} mt-1 w-full`} />
        </label>
        <div className="grid grid-cols-4 gap-2">
          <label>
            <span className={labelCls}>Questions</span>
            <input type="number" min={1} max={20} value={f.questions} onChange={(e) => setF({ ...f, questions: e.target.value })} className={`${inputCls} mt-1 w-full`} autoFocus />
          </label>
          <label>
            <span className={labelCls}>Correct</span>
            <input type="number" min={0} value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Min</span>
            <input type="number" min={0} value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Sec</span>
            <input type="number" min={0} max={59} value={f.sec} onChange={(e) => setF({ ...f, sec: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
        </div>
        <Footer {...s} label="Log passage" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function MistakeForm({ onClose }: { onClose: () => void }) {
  const s = useSubmit(onClose);
  const [f, setF] = useState({ source: "UWorld", section: "", topic_id: "", reason: "content", question: "", takeaway: "" });
  return (
    <Modal title="Log a mistake" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          s.submit(
            () => api("mistakes", "POST", { ...f, date: localToday() }),
            () => setF({ ...f, question: "", takeaway: "" })
          );
        }}
      >
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={labelCls}>Source</span>
            <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Why</span>
            <select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={`${inputCls} mt-1 w-full`}>
              {MISTAKE_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SectionSelect value={f.section} onChange={(v) => setF({ ...f, section: v, topic_id: "" })} emptyLabel="Section…" className="w-full" />
          <TopicSelect value={f.topic_id} onChange={(v) => setF({ ...f, topic_id: v })} section={f.section || undefined} className="w-full" placeholder="Topic…" />
        </div>
        <label className="block">
          <span className={labelCls}>The question (what was asked)</span>
          <textarea value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} rows={2} className={`${inputCls} mt-1 w-full`} autoFocus />
        </label>
        <label className="block">
          <span className={labelCls}>Takeaway (what to remember)</span>
          <textarea value={f.takeaway} onChange={(e) => setF({ ...f, takeaway: e.target.value })} rows={2} className={`${inputCls} mt-1 w-full`} />
        </label>
        <Footer {...s} label="Log mistake" onClose={onClose} />
      </form>
    </Modal>
  );
}
