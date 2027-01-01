"use client";

import { useState } from "react";
import type { Task } from "../../../lib/queries";
import Modal from "../../components/Modal";
import { api, errMsg, quietBtnCls } from "../../ui";

/** Empties the schedule: everything, or from today on. */
export default function ClearSchedule({ tasks, today, onClose, onCleared }: { tasks: Task[]; today: string; onClose: () => void; onCleared: (removed: Task[]) => void }) {
  const [all, setAll] = useState(true);
  const [keepDone, setKeepDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gone = tasks.filter((t) => t.id > 0 && (all || t.date >= today) && !(keepDone && t.done));
  const work = gone.filter((t) => t.kind === "work").length;
  const blocks = (n: number) => `${n.toLocaleString()} ${n === 1 ? "block" : "blocks"}`;
  return (
    <Modal title="Clear the schedule" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api("tasks/clear", "POST", { from: all ? "" : today, keep_done: keepDone });
            onCleared(gone);
          } catch (err) {
            setError(errMsg(err));
            setBusy(false);
          }
        }}
      >
        <div className="space-y-2 text-sm text-subtle">
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" checked={all} onChange={() => setAll(true)} className="accent-[#4a7c59]" /> Everything, past and future
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" checked={!all} onChange={() => setAll(false)} className="accent-[#4a7c59]" /> Only from today on
          </label>
          <label className="flex items-center gap-2 pt-1">
            <input type="checkbox" checked={keepDone} onChange={(e) => setKeepDone(e.target.checked)} className="accent-[#4a7c59]" /> Keep blocks I&apos;ve finished
          </label>
        </div>
        <p className="text-sm text-prose" role="status">
          Removes {blocks(gone.length)}
          {work > 0 && `, including ${work.toLocaleString()} WORK`}.
        </p>
        <p className="text-xs text-faint">Your logged study time, cards, exam date and custom blocks in the palette all stay. You can undo until you leave the page.</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button disabled={busy || !gone.length} className="rounded border border-red-400/60 bg-red-400/10 px-3 py-1.5 text-sm text-red-300 transition-colors hover:bg-red-400/20 disabled:opacity-40">
            {busy ? "Clearing…" : `Clear ${blocks(gone.length)}`}
          </button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
