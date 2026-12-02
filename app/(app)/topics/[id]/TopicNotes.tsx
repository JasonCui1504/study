"use client";

import { useEffect, useRef, useState } from "react";
import AddCardDialog from "../../../components/AddCardDialog";
import { api, errMsg, ghostCls, inputCls, labelCls, panelCls } from "../../../ui";

const CONF = ["Not rated", "Lost", "Shaky", "Okay", "Solid", "Mastered"];

/** The notes editor (saves as you type) and the confidence rating for one topic. */
export default function TopicNotes({ topicId, initialNotes, initialConfidence, canCard }: { topicId: string; initialNotes: string; initialConfidence: number; canCard: boolean }) {
  const [notes, setNotes] = useState(initialNotes);
  const [conf, setConf] = useState(initialConfidence);
  const [status, setStatus] = useState("");
  const [card, setCard] = useState<string | null>(null);
  const saved = useRef(initialNotes);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (notes === saved.current) return;
    setStatus("Unsaved…");
    const t = setTimeout(async () => {
      try {
        await api("topics", "PATCH", { topic_id: topicId, notes });
        saved.current = notes;
        setStatus("Saved");
      } catch (err) {
        setStatus(errMsg(err));
      }
    }, 800);
    return () => clearTimeout(t);
  }, [notes, topicId]);

  async function rate(c: number) {
    const before = conf;
    setConf(c);
    try {
      await api("topics", "PATCH", { topic_id: topicId, confidence: c });
    } catch (err) {
      setConf(before);
      setStatus(errMsg(err));
    }
  }

  function selectionToCard() {
    const el = area.current;
    const sel = el ? notes.slice(el.selectionStart, el.selectionEnd).trim() : "";
    setCard(sel);
  }

  return (
    <section className={panelCls}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 className="text-base font-medium text-prose">Notes</h2>
        <span className="text-[11px] text-faint">{status}</span>
        <div className="ml-auto flex items-center gap-1">
          <span className={`${labelCls} mr-1`}>Confidence</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => rate(conf === n ? 0 : n)}
              title={CONF[n]}
              className={`h-7 w-7 rounded border text-xs tabular-nums ${conf === n ? "border-accent bg-accent-dim text-prose" : "border-line text-faint hover:text-prose"}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <textarea
        ref={area}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={12}
        placeholder="Key ideas, equations, mnemonics, things you keep getting wrong… Saves as you type."
        className={`${inputCls} w-full font-mono text-[13px] leading-relaxed`}
      />
      {canCard && (
        <button onClick={selectionToCard} className={`${ghostCls} mt-1`}>
          + Make a card (from selected text)
        </button>
      )}
      {card != null && <AddCardDialog front={card} topicId={topicId} tags="notes" onClose={() => setCard(null)} />}
    </section>
  );
}
