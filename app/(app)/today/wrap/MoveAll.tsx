"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errMsg, quietBtnCls } from "../../../ui";

/** Moves every listed block to `date` as "any time" (so nothing clashes with what's already there). */
export default function MoveAll({ ids, date }: { ids: number[]; date: string }) {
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
            for (const id of ids) await api(`tasks/${id}`, "PATCH", { date, start_min: null });
            router.refresh();
          } catch (err) {
            setError(errMsg(err));
          } finally {
            setBusy(false);
          }
        }}
        className={quietBtnCls}
      >
        {busy ? "Moving…" : ids.length === 1 ? "Move it to tomorrow" : `Move all ${ids.length} to tomorrow`}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
