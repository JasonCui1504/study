"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errMsg, quietBtnCls } from "../ui";

/** Moves unfinished blocks from earlier days onto today. The planner isn't re-run. */
export default function MoveMissed() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await api("tasks/missed", "POST");
            router.refresh();
          } catch (err) {
            setError(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
        className={quietBtnCls}
      >
        {busy ? "Moving…" : "Move them to today"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
