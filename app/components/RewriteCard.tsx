"use client";

import { useState } from "react";
import { updateCopy } from "../../lib/offline";
import { emptyFact, factCard, type Fact } from "../../lib/fact";
import { render, renderCloze } from "../../lib/markup";
import { api, btnCls, errMsg, labelCls, quietBtnCls } from "../ui";
import FactInput from "./FactInput";
import Modal from "./Modal";

export type Rewritable = { id: number; kind: "basic" | "cloze"; front: string; back: string; extra: string; cloze_index: number };

/** Replace a card that won't stick with your own version. */
export default function RewriteCard({ card, onClose, onSaved }: { card: Rewritable; onClose: () => void; onSaved: () => void }) {
  const [fact, setFact] = useState<Fact>(emptyFact);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const made = factCard(fact);
  const html = card.kind === "cloze" ? renderCloze(card.front, card.cloze_index, true) : render(card.front);
  return (
    <Modal title="Put it in your own words" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!made || busy) return;
          setBusy(true);
          setError("");
          try {
            await api(`cards/${card.id}/rewrite`, "POST", made);
            void updateCopy(card.id, { suspended: 1 });
            onSaved();
          } catch (err) {
            setError(errMsg(err));
            setBusy(false);
          }
        }}
      >
        <div>
          <p className={labelCls}>The original</p>
          <div className="card-body mt-1 max-h-48 space-y-1 overflow-y-auto rounded bg-lift px-3 py-2 text-sm text-subtle">
            <div dangerouslySetInnerHTML={{ __html: html }} />
            {card.back && <div dangerouslySetInnerHTML={{ __html: render(card.back) }} />}
            {card.extra && <div className="text-xs text-faint" dangerouslySetInnerHTML={{ __html: render(card.extra) }} />}
          </div>
        </div>
        <FactInput fact={fact} onChange={setFact} autoFocus />
        <p className="text-xs text-faint">Yours goes into “Weak spots”, with any pictures from the original. The original is suspended, not deleted; you can turn it back on from its deck.</p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button disabled={!made || busy} className={btnCls}>
            {busy ? "Saving…" : "Replace with mine"}
          </button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
