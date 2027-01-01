"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Source } from "../../../../lib/decks";
import { api, errMsg, ghostCls, inputCls, quietBtnCls } from "../../../ui";

/** Which files a deck's cards came from, and a way to name one imported before names were kept. */
export default function DeckSources({ deckId, sources }: { deckId: number; sources: Source[] }) {
  const router = useRouter();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  if (!sources.length) return null;
  return (
    <div className="mt-1 text-xs text-faint">
      <span>From </span>
      {sources.map((s, i) => (
        <span key={`${s.upload_id}${s.label}`}>
          {i > 0 && ", "}
          <span className="text-subtle [overflow-wrap:anywhere]">{s.label}</span>
          {(sources.length > 1 || s.date) && ` (${[`${s.cards} cards`, s.date && `imported ${new Date(`${s.date.replace(" ", "T")}Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`].filter(Boolean).join(", ")})`}
          {s.unnamed && !naming && (
            <button onClick={() => setNaming(true)} className={`${ghostCls} ml-2 underline`}>
              name it
            </button>
          )}
        </span>
      ))}
      {naming && (
        <form
          className="mt-2 flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("uploads", "POST", { name, deck_id: deckId });
              setNaming(false);
              router.refresh();
            } catch (err) {
              setError(errMsg(err));
            }
          }}
        >
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="File name" placeholder="e.g. Mr_Pankow_PS.apkg" className={`${inputCls} w-64 max-sm:text-base`} />
          <button disabled={!name.trim()} className={quietBtnCls}>
            Save
          </button>
          <button type="button" onClick={() => setNaming(false)} className={ghostCls}>
            Cancel
          </button>
          <span className="basis-full">Or import the same file again: nothing is duplicated, and every deck from it gets its name.</span>
          {error && <span className="text-red-400">{error}</span>}
        </form>
      )}
    </div>
  );
}
