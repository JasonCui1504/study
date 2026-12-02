"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Checkin } from "../../lib/checkin";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../ui";
import Modal from "./Modal";

const Scale = ({ value, onChange, low, high }: { value: number | null; onChange: (v: number) => void; low: string; high: string }) => (
  <div className="mt-1 flex items-center gap-1.5">
    <span className="w-14 text-[11px] text-faint">{low}</span>
    {[1, 2, 3, 4, 5].map((n) => (
      <button
        key={n}
        type="button"
        onClick={() => onChange(n)}
        className={`h-8 w-8 rounded border text-sm tabular-nums ${value === n ? "border-accent bg-accent-dim text-prose" : "border-line text-faint hover:text-prose"}`}
      >
        {n}
      </button>
    ))}
    <span className="text-[11px] text-faint">{high}</span>
  </div>
);

/** The ~30-second daily check-in, in a modal. */
export function CheckinDialog({ date, initial, onClose }: { date: string; initial?: Checkin | null; onClose: () => void }) {
  const router = useRouter();
  const [sleep, setSleep] = useState(initial?.sleep != null ? String(initial.sleep) : "");
  const [energy, setEnergy] = useState<number | null>(initial?.energy ?? null);
  const [stress, setStress] = useState<number | null>(initial?.stress ?? null);
  const [win, setWin] = useState(initial?.win ?? "");
  const [fix, setFix] = useState(initial?.fix ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("checkins", "PUT", { date, sleep, energy, stress, win, fix });
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Daily check-in" onClose={onClose}>
      <div className="space-y-3">
        <label className="block">
          <span className={labelCls}>Sleep last night (hours)</span>
          <input type="number" min={0} max={16} step={0.5} value={sleep} onChange={(e) => setSleep(e.target.value)} className={`${inputCls} mt-1 w-28`} />
        </label>
        <div>
          <span className={labelCls}>Energy</span>
          <Scale value={energy} onChange={setEnergy} low="drained" high="great" />
        </div>
        <div>
          <span className={labelCls}>Stress</span>
          <Scale value={stress} onChange={setStress} low="calm" high="maxed" />
        </div>
        <label className="block">
          <span className={labelCls}>One win today</span>
          <input value={win} onChange={(e) => setWin(e.target.value)} className={`${inputCls} mt-1 w-full`} placeholder="e.g. finally got Lineweaver–Burk" />
        </label>
        <label className="block">
          <span className={labelCls}>One thing to fix tomorrow</span>
          <input value={fix} onChange={(e) => setFix(e.target.value)} className={`${inputCls} mt-1 w-full`} placeholder="e.g. start CARS before noon" />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button onClick={save} disabled={busy} className={btnCls}>
            Save check-in
          </button>
          <button onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Dashboard / Today panel: today's check-in, last night's "fix" and any burnout warning. */
export default function CheckinPanel({ date, today, yesterday, warning }: { date: string; today: Checkin | null; yesterday: Checkin | null; warning: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center">
        <h2 className="text-base font-medium text-prose">Check-in</h2>
        <button onClick={() => setOpen(true)} className="ml-auto text-xs text-faint hover:text-prose">
          {today ? "Edit" : "Check in →"}
        </button>
      </div>
      {yesterday?.fix && (
        <p className="mt-2 text-sm text-subtle">
          <span className="text-faint">Today&apos;s fix (from last night): </span>
          {yesterday.fix}
        </p>
      )}
      {today ? (
        <p className="mt-2 text-xs text-faint">
          {today.sleep != null && `${today.sleep} h sleep · `}
          {today.energy != null && `energy ${today.energy}/5 · `}
          {today.stress != null && `stress ${today.stress}/5`}
          {today.win && <span className="block text-subtle">Win: {today.win}</span>}
        </p>
      ) : (
        <button onClick={() => setOpen(true)} className={`${quietBtnCls} mt-3 w-full`}>
          30-second check-in: sleep, energy, stress
        </button>
      )}
      {warning && <p className="mt-3 rounded border border-[#c98500]/40 bg-[#c98500]/10 px-3 py-2 text-xs text-subtle">⚠ {warning}</p>}
      {open && <CheckinDialog date={date} initial={today} onClose={() => setOpen(false)} />}
    </section>
  );
}
