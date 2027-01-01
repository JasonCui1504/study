"use client";

import { useState } from "react";
import type { Task } from "../../../lib/queries";
import { clock, niceDate } from "../../../lib/time";
import { moves, moveZone, zoneName, type Move } from "../../../lib/zone";
import Modal from "../../components/Modal";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../../ui";

export type ZoneUndo = { before: { id: number; date: string; start_min: number }[]; schedule_zone: string };

const COMMON = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];
const city = (z: string) => z.replace(/_/g, " ");

/** Adjusts upcoming blocks made in one time zone to the one you're in now. */
export default function ZoneDialog({ tasks, today, zone, blocksZone, onClose, onDone }: { tasks: Task[]; today: string; zone: string; blocksZone: string; onClose: () => void; onDone: (undo: ZoneUndo) => void }) {
  const [from, setFrom] = useState(blocksZone);
  const [move, setMove] = useState<Move>("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const others = Intl.supportedValuesOf("timeZone").filter((z) => !COMMON.includes(z));
  const shifted = from
    ? tasks
        .filter((t) => moves(t, today, move))
        .map((t) => ({ t, to: moveZone(t.date, t.start_min!, from, zone) }))
        .filter(({ t, to }) => to.date !== t.date || to.start_min !== t.start_min)
    : [];
  const first = shifted[0];
  const options: { id: Move; label: string; desc: string }[] = [
    { id: "all", label: "Move every block", desc: "They happen at the same moment, shown on your new clock." },
    { id: "work", label: "Move only WORK blocks", desc: "For a job that keeps its old hours while you study at the same clock time." },
    { id: "none", label: "Keep the clock times", desc: "9:00 AM stays 9:00 AM where you are now." },
  ];
  return (
    <Modal title="Adjust the schedule's time zone" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            onDone(await api<ZoneUndo>("tasks/zone", "POST", { from, move }));
          } catch (err) {
            setError(errMsg(err));
            setBusy(false);
          }
        }}
      >
        <label className="block space-y-1">
          <span className={labelCls}>Your blocks were made in</span>
          <select value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-full`}>
            <option value="">Choose a time zone…</option>
            <optgroup label="United States">
              {COMMON.map((z) => (
                <option key={z} value={z}>
                  {zoneName(z)} ({city(z.split("/")[1])})
                </option>
              ))}
            </optgroup>
            <optgroup label="Everywhere">
              {from && !COMMON.includes(from) && !others.includes(from) && <option value={from}>{city(from)}</option>}
              {others.map((z) => (
                <option key={z} value={z}>
                  {city(z)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <p className="text-sm text-subtle">
          You&apos;re now on <span className="text-prose">{zoneName(zone)}</span> <span className="text-faint">({city(zone)}, from this device)</span>
        </p>
        <div className="space-y-2">
          {options.map((o) => (
            <label key={o.id} className="flex items-start gap-2 text-sm text-prose">
              <input type="radio" name="move" checked={move === o.id} onChange={() => setMove(o.id)} className="mt-1 accent-[#4a7c59]" />
              <span>
                {o.label}
                <span className="block text-xs text-faint">{o.desc}</span>
              </span>
            </label>
          ))}
        </div>
        {from && (
          <p role="status" className="text-sm text-prose">
            {first
              ? `Moves ${shifted.length.toLocaleString()} ${shifted.length === 1 ? "block" : "blocks"}. First: ${first.t.title}, ${niceDate(first.t.date)} ${clock(first.t.start_min!)} → ${first.to.date !== first.t.date ? `${niceDate(first.to.date)} ` : ""}${clock(first.to.start_min)}.`
              : "No block times change."}
          </p>
        )}
        <p className="text-xs text-faint">Only unfinished blocks from today on. Blocks with no time, and the exam, stay put.</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button disabled={busy || !from} className={btnCls}>
            {busy ? "Saving…" : first ? `Move ${shifted.length.toLocaleString()} ${shifted.length === 1 ? "block" : "blocks"}` : "Keep times"}
          </button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
