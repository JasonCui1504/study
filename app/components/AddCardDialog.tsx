"use client";

import { useEffect, useState } from "react";
import { api, btnCls, errMsg, inputCls, labelCls, quietBtnCls } from "../ui";
import Modal from "./Modal";
import TopicSelect from "./TopicSelect";

const LAST_DECK = "study:last-deck";

/** Adds one flashcard to a deck (remembers the last deck used). */
export default function AddCardDialog({
  front: f0 = "",
  back: b0 = "",
  topicId: t0 = "",
  tags = "",
  onClose,
  onSaved,
}: {
  front?: string;
  back?: string;
  topicId?: string;
  tags?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [decks, setDecks] = useState<{ id: number; name: string }[] | null>(null);
  const [deck, setDeck] = useState("");
  const [front, setFront] = useState(f0);
  const [back, setBack] = useState(b0);
  const [topicId, setTopicId] = useState(t0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ decks: { id: number; name: string }[] }>("decks")
      .then((r) => {
        setDecks(r.decks);
        let last = "";
        try {
          last = localStorage.getItem(LAST_DECK) ?? "";
        } catch {
          // ignore
        }
        setDeck(r.decks.some((d) => String(d.id) === last) ? last : String(r.decks[0]?.id ?? ""));
      })
      .catch((err) => setError(errMsg(err)));
  }, []);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api("cards", "POST", { deck_id: Number(deck), front, back, topic_id: topicId || null, tags });
      try {
        localStorage.setItem(LAST_DECK, deck);
      } catch {
        // ignore
      }
      onSaved?.();
      onClose();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Add flashcard" onClose={onClose}>
      <div className="space-y-3">
        <label className="block">
          <span className={labelCls}>Deck</span>
          <select value={deck} onChange={(e) => setDeck(e.target.value)} className={`${inputCls} mt-1 w-full`}>
            {!decks && <option>Loading…</option>}
            {decks?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>Front</span>
          <textarea value={front} onChange={(e) => setFront(e.target.value)} rows={2} className={`${inputCls} mt-1 w-full`} placeholder="Question, or text with {{c1::cloze}}" autoFocus />
        </label>
        <label className="block">
          <span className={labelCls}>Back</span>
          <textarea value={back} onChange={(e) => setBack(e.target.value)} rows={3} className={`${inputCls} mt-1 w-full`} />
        </label>
        <label className="block">
          <span className={labelCls}>Topic (optional)</span>
          <TopicSelect value={topicId} onChange={setTopicId} className="mt-1 w-full" />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save} disabled={busy || !deck || !front.trim()} className={btnCls}>
            Add card
          </button>
          <button onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
