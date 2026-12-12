"use client";

import { useState } from "react";
import { RESET_PARTS, RESET_WORD } from "../../../lib/reset";
import { api, errMsg, inputCls, labelCls } from "../../ui";

/** Clears whole areas of data so you can start entering your own. */
export default function StartFresh() {
  const [picked, setPicked] = useState<Set<string>>(new Set(RESET_PARTS.map((p) => p.id)));
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function go() {
    setBusy(true);
    setMsg("");
    try {
      await api("reset", "POST", { parts: [...picked], confirm: word });
      // A full reload on purpose, so the settings form, header timer and every cached page start from the empty state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/settings?cleared=1");
    } catch (err) {
      setMsg(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <section id="start-fresh" className="scroll-mt-24 space-y-3 rounded-lg border border-red-400/30 bg-surface p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-medium text-prose">Start fresh</h2>
        <p className="text-xs text-faint">
          Clears the areas you tick so you can add your own. This can&apos;t be undone, so download a backup first. Your login stays, and the starter decks, books and AAMC list
          won&apos;t come back. The built-in schedule blocks always stay available.
        </p>
      </div>
      <div className="flex gap-3 text-xs">
        <button onClick={() => setPicked(new Set(RESET_PARTS.map((p) => p.id)))} className="text-faint hover:text-prose">
          Tick all
        </button>
        <button onClick={() => setPicked(new Set())} className="text-faint hover:text-prose">
          Untick all
        </button>
      </div>
      <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {RESET_PARTS.map((p) => (
          <li key={p.id}>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={picked.has(p.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(p.id);
                  else next.delete(p.id);
                  setPicked(next);
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-[#d95926]"
              />
              <span>
                <span className="block text-prose">{p.label}</span>
                <span className="block text-[11px] text-faint">{p.desc}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <label>
          <span className={labelCls}>Type “{RESET_WORD}” to confirm</span>
          <input value={word} onChange={(e) => setWord(e.target.value)} className={`${inputCls} mt-1 block w-40`} autoComplete="off" />
        </label>
        <button
          onClick={go}
          disabled={busy || !picked.size || word.trim().toLowerCase() !== RESET_WORD}
          className="rounded border border-red-400/60 bg-red-400/10 px-3 py-1.5 text-sm text-red-300 transition-colors hover:bg-red-400/20 disabled:opacity-40"
        >
          Clear {picked.size === RESET_PARTS.length ? "everything" : `${picked.size} area${picked.size === 1 ? "" : "s"}`}
        </button>
        {msg && <span className="text-sm text-red-400">{msg}</span>}
      </div>
    </section>
  );
}
