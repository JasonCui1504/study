"use client";

import { useState } from "react";
import { LOGISTICS } from "../../lib/taper";
import { api, errMsg, panelCls } from "../ui";

/** Test-day logistics, ticked off as you go (saved in settings). */
export default function LogisticsChecklist({ done: initial, daysLeft }: { done: string[]; daysLeft: number }) {
  const [done, setDone] = useState(new Set(initial));
  const [error, setError] = useState("");

  async function toggle(id: string) {
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDone(next);
    try {
      await api("settings", "PATCH", { logistics_done: [...next] });
    } catch (err) {
      setDone(done);
      setError(errMsg(err));
    }
  }

  const count = LOGISTICS.filter((l) => done.has(l.id)).length;
  return (
    <section className={panelCls}>
      <div className="mb-2 flex items-center">
        <h2 className="text-base font-medium text-prose">Test-day checklist</h2>
        <span className="ml-2 text-xs text-faint">
          {count}/{LOGISTICS.length} · {daysLeft} {daysLeft === 1 ? "day" : "days"} to go
        </span>
      </div>
      <ul className="space-y-1.5">
        {LOGISTICS.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={done.has(l.id)} onChange={() => toggle(l.id)} className="mt-1 h-4 w-4 shrink-0 accent-[#4a7c59]" />
              <span className={done.has(l.id) ? "text-faint line-through" : "text-subtle"}>{l.label}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </section>
  );
}
