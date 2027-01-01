"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { plain } from "../../../../lib/markup";
import { niceDate } from "../../../../lib/time";
import QuickCard from "../../../components/QuickCard";
import RewriteCard, { type Rewritable } from "../../../components/RewriteCard";
import { btnCls, labelCls, panelCls, quietBtnCls } from "../../../ui";

export type OwnDeck = { id: number; name: string; suspended: number; total: number; ready: number };
export type Uncarded = { id: number; date: string; source: string; section: string; topic_id: string | null; reason: string; question: string; takeaway: string; images: string };
type Stubborn = Rewritable & { deck_name: string; misses: number };

const listCls = "divide-y divide-line rounded-lg border border-line bg-surface";

/** Your own cards: make them, study them, and see what still needs one. */
export default function MineClient({ decks, stubborn, uncarded, mistakesOn, start }: { decks: OwnDeck[]; stubborn: Stubborn[]; uncarded: Uncarded[]; mistakesOn: boolean; start: string }) {
  const router = useRouter();
  const [form, setForm] = useState<"missed" | "weak" | null>(start === "missed" && mistakesOn ? "missed" : start === "weak" ? "weak" : null);
  const [carding, setCarding] = useState<Uncarded | null>(null);
  const [rewriting, setRewriting] = useState<Stubborn | null>(null);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-prose">My cards</h1>
        <p className="text-sm text-faint">Cards you write yourself, on top of the pre-made decks. New ones come up before pre-made new cards.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {mistakesOn && (
          <button onClick={() => setForm("missed")} className={`${btnCls} py-4 text-base`}>
            + Missed question
          </button>
        )}
        <button onClick={() => setForm("weak")} className={`${quietBtnCls} py-4 text-base`}>
          + Weak spot
        </button>
      </div>

      {decks.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {decks.map((d) => (
            <div key={d.id} className={`${panelCls} flex items-center gap-3`}>
              <Link href={`/decks/${d.id}`} className="min-w-0 flex-1 hover:text-accent">
                <p className="text-sm text-prose">{d.name}</p>
                <p className="text-xs text-faint tabular-nums">
                  {d.total} {d.total === 1 ? "card" : "cards"} · {d.suspended ? "suspended" : `${d.ready} ready`}
                </p>
              </Link>
              {!d.suspended && (
                <Link href={`/review?deck=${d.id}`} className={quietBtnCls}>
                  Study
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      <section className="space-y-2">
        <h2 className={labelCls}>Cards you keep failing</h2>
        {stubborn.length ? (
          <ul className={listCls}>
            {stubborn.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm text-prose">{plain(c.front)}</p>
                  <p className="truncate text-xs text-faint">
                    Missed {c.misses}× · {c.deck_name}
                  </p>
                </div>
                <button onClick={() => setRewriting(c)} className={`${quietBtnCls} shrink-0`}>
                  In my words
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-faint">None right now. A card shows up here once you&apos;ve missed it several times.</p>
        )}
      </section>

      {uncarded.length > 0 && (
        <section className="space-y-2">
          <h2 className={labelCls}>Missed questions without a card</h2>
          <ul className={listCls}>
            {uncarded.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm text-prose">{m.question || m.takeaway || "📷 Screenshot"}</p>
                  <p className="truncate text-xs text-faint">
                    {niceDate(m.date)}
                    {m.source && ` · ${m.source}`}
                  </p>
                </div>
                <button onClick={() => setCarding(m)} className={`${quietBtnCls} shrink-0`}>
                  Make card
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {form && <QuickCard kind={form} onClose={() => setForm(null)} />}
      {carding && <QuickCard kind="missed" initial={{ ...carding, mistake_id: carding.id, fact: carding.takeaway }} onClose={() => setCarding(null)} />}
      {rewriting && (
        <RewriteCard
          card={rewriting}
          onClose={() => setRewriting(null)}
          onSaved={() => {
            setRewriting(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
