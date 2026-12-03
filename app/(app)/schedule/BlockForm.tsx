"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BlockTemplate } from "../../../lib/blocks";
import { KIND_LABELS, TASK_KINDS } from "../../../lib/planner";
import Modal from "../../components/Modal";
import SectionSelect from "../../components/SectionSelect";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../../ui";

/** Create or edit one of your own schedule blocks. */
export default function BlockForm({ block, onClose }: { block: Partial<BlockTemplate> | null; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    name: block?.name ?? "",
    kind: block?.kind ?? "custom",
    section: block?.section ?? "",
    duration_min: String(block?.duration_min ?? 60),
    notes: block?.notes ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = { ...f, duration_min: Number(f.duration_min) };
      if (block?.custom) await api(`blocks/${block.custom}`, "PATCH", payload);
      else await api("blocks", "POST", payload);
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={block?.custom ? "Edit block" : "New block"} onClose={onClose}>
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
        <label className="block">
          <span className={labelCls}>Default length (minutes)</span>
          <input type="number" min={5} max={720} step={5} value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: e.target.value })} className={`${inputCls} mt-1 w-32`} />
        </label>
        <label className="block">
          <span className={labelCls}>Notes (shown on the block)</span>
          <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} className={`${inputCls} mt-1 w-full`} />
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
                if (!confirm(`Delete the “${block.name}” block? Blocks already on the calendar stay.`)) return;
                await api(`blocks/${block.custom}`, "DELETE");
                onClose();
                router.refresh();
              }}
              className="ml-auto text-xs text-faint hover:text-red-400"
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
