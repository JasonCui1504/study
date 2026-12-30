"use client";

import { useState } from "react";
import { RESTORE_WORD, type BackupTable } from "../../../lib/backup";
import { makeBackup, missingImages, readBackup, restoreBackup, saveFile, type Backup } from "../../../lib/backup-file";
import { formatBytes } from "../../../lib/bytes";
import { api, errMsg, inputCls, labelCls, panelCls, quietBtnCls } from "../../ui";

const SHOWN: [BackupTable, string][] = [
  ["cards", "Flashcards"],
  ["reviews", "Card reviews"],
  ["mistakes", "Mistakes"],
  ["questions", "Bank questions"],
  ["practice_sets", "Question sets"],
  ["exams", "Exams"],
  ["sessions", "Study sessions"],
  ["tasks", "Schedule blocks"],
];

const day = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in this browser's time zone

type Picked = { backup: Backup; now: Record<string, number>; lost: number };

/** Downloads all your study data as one file, and puts one back. */
export default function BackupPanel() {
  const [images, setImages] = useState(true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [word, setWord] = useState("");

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(errMsg(err));
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  const download = () =>
    act(async () => {
      const b = await makeBackup(images, setStatus);
      saveFile(b.file, `mcat-study-backup-${day()}.zip`);
      setStatus(`Saved ${b.rows.toLocaleString()} rows${b.images ? ` and ${b.images.toLocaleString()} pictures` : ""} (${formatBytes(b.file.size)}).`);
    });

  const open = (file: File) =>
    act(async () => {
      setPicked(null);
      setWord("");
      setStatus("Reading the file…");
      const backup = await readBackup(file);
      const [{ counts }, missing] = await Promise.all([api<{ counts: Record<string, number> }>("restore"), missingImages(backup.used)]);
      setPicked({ backup, now: counts, lost: missing.filter((h) => !backup.images[h]).length });
      setStatus("");
    });

  const restore = (p: Picked) =>
    act(async () => {
      // Restoring never deletes pictures, so this copy can do without them.
      const safety = await makeBackup(false, () => setStatus("Saving a copy of what's here now…"));
      saveFile(safety.file, `mcat-study-before-restore-${day()}.zip`);
      await restoreBackup(p.backup, word, setStatus);
      setStatus("Done. Reloading…");
      // A full reload on purpose, so every cached page and the header timer start from the restored data.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/settings?restored=1");
    });

  const made = picked && new Date(picked.backup.exportedAt);
  return (
    <section className={`${panelCls} space-y-3`}>
      <h2 className="text-sm font-medium text-prose">Backup</h2>
      <p className="text-sm text-faint">
        Download everything you&apos;ve entered as one file: schedule, flashcards and review history, study time, practice, exams, mistakes, notes, check-ins, settings and
        pictures. Your password and notification keys aren&apos;t included. Worth doing every week or two.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={download} disabled={busy} className={quietBtnCls}>
          Download backup
        </button>
        <label className={`${quietBtnCls} cursor-pointer focus-within:border-accent ${busy ? "pointer-events-none opacity-50" : ""}`}>
          Restore a backup…
          <input
            type="file"
            accept=".zip,.json,application/zip,application/json"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void open(file);
            }}
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-faint">
          <input type="checkbox" checked={images} onChange={(e) => setImages(e.target.checked)} className="accent-[#4a7c59]" />
          Include pictures
        </label>
      </div>

      {picked && (
        <div className="space-y-3 rounded border border-[#c98500]/50 p-3 sm:p-4">
          <p className="text-sm text-prose">
            Backup from {made && !Number.isNaN(made.getTime()) ? made.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "an unknown date"}
          </p>
          <table className="w-full max-w-sm text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-faint">
                <th className="font-normal" />
                <th className="text-right font-normal">Now</th>
                <th className="text-right font-normal">After</th>
              </tr>
            </thead>
            <tbody>
              {SHOWN.map(([t, label]) => {
                const now = Number(picked.now[t] ?? 0);
                const after = picked.backup.tables[t]?.length ?? now;
                return (
                  <tr key={t}>
                    <td className="text-subtle">{label}</td>
                    <td className="text-right text-faint">{now.toLocaleString()}</td>
                    <td className={`text-right ${after < now ? "text-[#e0a030]" : "text-prose"}`}>{after.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {picked.lost > 0 && (
            <p className="text-xs text-[#e0a030]">
              {picked.lost.toLocaleString()} {picked.lost === 1 ? "picture isn't" : "pictures aren't"} in this file or on the site, so {picked.lost === 1 ? "it" : "they"} will show as missing.
            </p>
          )}
          <p className="text-xs text-faint">
            This replaces everything on the site with the backup; anything added since then is gone. A copy of what&apos;s here now is downloaded first, so you can go back.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              <span className={labelCls}>Type “{RESTORE_WORD}” to confirm</span>
              <input value={word} onChange={(e) => setWord(e.target.value)} disabled={busy} autoComplete="off" autoCapitalize="none" className={`${inputCls} mt-1 block w-40 max-sm:text-base`} />
            </label>
            <button
              onClick={() => restore(picked)}
              disabled={busy || word.trim().toLowerCase() !== RESTORE_WORD}
              className="rounded border border-[#c98500]/60 bg-[#c98500]/10 px-3 py-1.5 text-sm text-prose transition-colors hover:bg-[#c98500]/20 disabled:opacity-40"
            >
              Replace with this backup
            </button>
            <button onClick={() => setPicked(null)} disabled={busy} className={quietBtnCls}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <p role="status" className={`text-xs ${error ? "text-red-400" : "text-faint"}`}>
        {error || status}
      </p>
    </section>
  );
}
