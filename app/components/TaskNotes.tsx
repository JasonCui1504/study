"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseNotes, setItem } from "../../lib/checklist";
import { api, errMsg } from "../ui";

/**
 * A block's notes from the Schedule, with "- " lines as tick boxes. Ticking the
 * last one marks the block done; unticking one on a done block reopens it.
 * The parent keys this by the notes, so a refresh brings in edits made elsewhere.
 */
export default function TaskNotes({ id, notes, done, large }: { id: number; notes: string; done: boolean; large?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lines = parseNotes(text);
  if (!lines.length) return null;

  async function toggle(line: number, on: boolean) {
    const next = setItem(text, line, on);
    const items = parseNotes(next).filter((l) => l.kind === "item");
    const allDone = items.every((l) => l.kind === "item" && l.done);
    const patch: { notes: string; done?: boolean } = { notes: next };
    if (allDone && !done) patch.done = true;
    if (!allDone && done) patch.done = false;
    const before = text;
    setText(next);
    setBusy(true);
    setError("");
    try {
      await api(`tasks/${id}`, "PATCH", patch);
      router.refresh();
    } catch (err) {
      setText(before);
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const size = large ? "text-sm" : "text-xs";
  return (
    <div className={`mt-1 space-y-0.5 ${size}`}>
      {lines.map((l, i) =>
        l.kind === "text" ? (
          <p key={i} className="text-subtle">
            {l.text}
          </p>
        ) : (
          <label key={i} className={`flex cursor-pointer items-start gap-2 py-0.5 ${l.done ? "text-faint line-through" : "text-subtle"}`}>
            <input
              type="checkbox"
              checked={l.done}
              disabled={busy}
              onChange={(e) => toggle(l.line, e.target.checked)}
              className={`${large ? "mt-0.5" : "mt-px"} h-3.5 w-3.5 shrink-0 accent-[#4a7c59]`}
            />
            <span className="min-w-0">{l.text}</span>
          </label>
        )
      )}
      {error && <p className="text-red-400">{error}</p>}
    </div>
  );
}
