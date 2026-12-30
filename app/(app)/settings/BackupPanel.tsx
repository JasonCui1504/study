"use client";

import { useState } from "react";
import { BACKUP_FORMAT, BACKUP_TABLES } from "../../../lib/backup";
import { api, errMsg, panelCls, quietBtnCls } from "../../ui";

/** Downloads all your study data as one JSON file, fetched a table (and a page) at a time. */
export default function BackupPanel() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function download() {
    setBusy(true);
    setError("");
    try {
      const tables: Record<string, unknown[]> = {};
      let total = 0;
      for (const table of BACKUP_TABLES) {
        const rows: unknown[] = [];
        for (let more = true; more; ) {
          setStatus(`Saving ${table.replace(/_/g, " ")}…`);
          const page = await api<{ rows: unknown[]; more: boolean }>(`backup?table=${table}&offset=${rows.length}`);
          rows.push(...page.rows);
          more = page.more;
        }
        tables[table] = rows;
        total += rows.length;
      }
      const now = new Date();
      const file = JSON.stringify({ format: BACKUP_FORMAT, version: 1, exported_at: now.toISOString(), tables }, null, 1);
      const day = now.toLocaleDateString("en-CA"); // YYYY-MM-DD in this browser's time zone
      const url = URL.createObjectURL(new Blob([file], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `mcat-study-backup-${day}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus(`Saved ${total.toLocaleString()} rows (${(file.length / 1_048_576).toFixed(1)} MB).`);
    } catch (err) {
      setError(errMsg(err));
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${panelCls} space-y-2`}>
      <h2 className="text-sm font-medium text-prose">Backup</h2>
      <p className="text-sm text-faint">
        Download everything you&apos;ve entered as one file: schedule, flashcards and review history, study time, practice, exams, mistakes,
        notes, check-ins and settings. Your password, notification keys and card images aren&apos;t included (import the Anki file again to get images back). Worth doing every week or two.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={download} disabled={busy} className={quietBtnCls}>
          {busy ? "Preparing…" : "Download backup"}
        </button>
        {status && <span className="text-xs text-faint">{status}</span>}
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
    </section>
  );
}
