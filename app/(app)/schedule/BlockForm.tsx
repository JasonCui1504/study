"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BlockTemplate } from "../../../lib/blocks";
import { KIND_LABELS, TASK_KINDS } from "../../../lib/planner";
import Modal from "../../components/Modal";
import DurationInput from "../../components/DurationInput";
import SectionSelect from "../../components/SectionSelect";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../../ui";

/** Create or edit a schedule block: one of your own, or a built-in one (saved as your version of it). */
export default function BlockForm({ block, onClose }: { block: Partial<BlockTemplate> | null; onClose: () => void }) {
  const router = useRouter();
  const builtin = block?.key?.startsWith("b:") ? block.key : null;
  const [f, setF] = useState({
    name: block?.name ?? "",
    kind: block?.kind ?? "custom",
    section: block?.section ?? "",
    duration_min: block?.duration_min ?? 60,
    notes: block?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (block?.custom) await api(`blocks/${block.custom}`, "PATCH", f);
      else await api("blocks", "POST", { ...f, builtin });
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={block?.custom || builtin ? "Edit block" : "New block"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <label className="block">
          <span className={labelCls}>Name</span>
          <input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Kaplan B/B chapter, Commute flashcards, Lab shift" className={`${inputCls} mt-1 w-full`} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={labelCls}>Category</span>
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`${inputCls} mt-1 w-full`}>
              {TASK_KINDS.filter((k) => k !== "exam").map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={labelCls}>Section</span>
            <SectionSelect value={f.section} onChange={(v) => setF({ ...f, section: v })} emptyLabel="None / mixed" className="mt-1 w-full" />
          </label>
        </div>
        <div>
          <span className={labelCls}>Default length</span>
          <DurationInput minutes={f.duration_min} onChange={(v) => setF((x) => ({ ...x, duration_min: v }))} className="mt-1" />
        </div>
        <label className="block">
          <span className={labelCls}>Notes (shown on the block)</span>
          <textarea
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            rows={3}
            placeholder={"Kaplan Biochem ch. 2\n- Read pp. 41–58\n- Redo the practice problems"}
            className={`${inputCls} mt-1 w-full`}
          />
          <span className="mt-1 block text-[11px] text-faint">Start a line with “- ” to make it a tick box on Today. Add as many as you like.</span>
        </label>
        <p className="text-[11px] text-faint">
          The category decides how the balance check counts it. Work, Rest and Exam day aren&apos;t study time.
        </p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center gap-2">
          <button disabled={busy || !f.name.trim()} className={btnCls}>
            Save block
          </button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
          {block?.custom && (
            <button
              type="button"
              onClick={async () => {
                const q = builtin ? `Put “${block.name}” back to its original settings?` : `Delete the “${block.name}” block? Blocks already on the calendar stay.`;
                if (!confirm(q)) return;
                await api(`blocks/${block.custom}`, "DELETE");
                onClose();
                router.refresh();
              }}
              className="ml-auto text-xs text-faint hover:text-red-400"
            >
              {builtin ? "Reset to default" : "Delete"}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
