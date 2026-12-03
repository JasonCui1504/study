"use client";

import { useState } from "react";
import AnkiImport from "../../components/AnkiImport";
import { panelCls } from "../../ui";

/** The "Import from Anki" button on the decks page, opening the .apkg importer. */
export default function ImportAnki({ decks, startOpen = false }: { decks: { id: number; name: string }[]; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="rounded border border-line px-3 py-1.5 text-sm text-subtle hover:border-accent hover:text-prose">
        Import from Anki
      </button>
    );
  }
  return (
    <section className={`${panelCls} w-full`}>
      <div className="mb-2 flex items-center">
        <h2 className="text-base font-medium text-prose">Import from Anki</h2>
        <button onClick={() => setOpen(false)} className="ml-auto text-sm text-faint hover:text-prose">
          Close
        </button>
      </div>
      <AnkiImport decks={decks} />
    </section>
  );
}
