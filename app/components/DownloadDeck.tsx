"use client";

import { useEffect, useState } from "react";
import { downloadDeck, OFFLINE_EVENT, offlineDecks, offlineSupported, removeDeck } from "../../lib/offline";
import { errMsg, quietBtnCls } from "../ui";

/** Download / Remove button for one deck, on this device. */
export default function DownloadDeck({ deckId }: { deckId: number }) {
  const [has, setHas] = useState<boolean | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!offlineSupported()) return;
    const check = () => offlineDecks().then((d) => setHas(d.some((x) => x.id === deckId)), () => {});
    check();
    window.addEventListener(OFFLINE_EVENT, check);
    return () => window.removeEventListener(OFFLINE_EVENT, check);
  }, [deckId]);
  if (has == null) return null;

  async function toggle() {
    setError("");
    setBusy(has ? "Removing…" : "Downloading…");
    try {
      if (has) await removeDeck(deckId);
      else await downloadDeck(deckId, (done, total) => total && setBusy(`Images ${done} / ${total}`));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <button onClick={toggle} disabled={!!busy} className={quietBtnCls} title={has ? "Delete this device's copy; the deck stays on the site" : "Keep a copy on this device to study without internet"}>
        {busy || (has ? "Remove download" : "↓ Download")}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </>
  );
}
