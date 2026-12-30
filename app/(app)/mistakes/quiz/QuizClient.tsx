"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MISTAKE_REASONS } from "../../../../lib/mistake-reasons";
import { mediaHashes } from "../../../../lib/media";
import { render } from "../../../../lib/markup";
import { topic } from "../../../../lib/outline";
import { INTERVALS, type QuizItem } from "../../../../lib/requiz-schedule";
import { sectionColor, sectionShort } from "../../../../lib/sections";
import { niceDate } from "../../../../lib/time";
import { Shots } from "../../../components/Shots";
import { api, btnCls, errMsg, labelCls, panelCls, quietBtnCls } from "../../../ui";

const LETTERS = "ABCDEFGHIJ";

/** Screenshots that aren't already part of the bank question shown. */
function extraShots(m: QuizItem): string {
  const shown = new Set(m.stem ? mediaHashes(`${m.passage}\n${m.stem}\n${m.choices}`) : []);
  return m.images
    .split(" ")
    .filter((h) => !shown.has(h))
    .join(" ");
}

/** One due mistake at a time: try it, reveal the answer and your takeaway, then say whether you got it. */
export default function QuizClient({ items }: { items: QuizItem[] }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const m = items[i];
  const choices: string[] = m?.choices ? (() => { try { return JSON.parse(m.choices!); } catch { return []; } })() : [];

  async function grade(correct: boolean) {
    if (!m) return;
    setBusy(true);
    setError("");
    try {
      await api(`mistakes/${m.id}/quiz`, "POST", { correct });
      if (correct) setRight((r) => r + 1);
      setI((x) => x + 1);
      setShown(false);
      setPicked(null);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || busy || !m) return;
      if (e.key === " " && !shown) {
        e.preventDefault();
        setShown(true);
      } else if (shown && (e.key === "1" || e.key === "2")) grade(e.key === "2");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-end gap-3">
        <div className="mr-auto">
          <h1 className="text-xl font-medium text-prose">Mistake re-quiz</h1>
          <p className="text-sm text-faint">
            Old mistakes come back after {INTERVALS.join(", ")} days while you keep getting them right.
          </p>
        </div>
        <Link href="/mistakes" className="text-xs text-faint hover:text-prose">
          Mistake log →
        </Link>
      </div>

      {!m ? (
        <div className={`${panelCls} text-center`}>
          <p className="text-lg text-prose">{items.length ? "Done for today 🎉" : "Nothing due."}</p>
          <p className="mt-1 text-sm text-faint">
            {items.length ? `${right} of ${items.length} right.` : "Mistakes you log (with the question written down) come back here the next day."}
          </p>
        </div>
      ) : (
        <div className={panelCls}>
          <div className="mb-3 flex items-center gap-2 text-xs text-faint">
            <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(m.section) }} />
            {sectionShort(m.section)}
            {m.topic_id && ` · ${topic(m.topic_id)?.name ?? m.topic_id}`}
            <span className="ml-auto tabular-nums">
              {i + 1} / {items.length}
            </span>
          </div>
          {m.passage && <div className="card-body mb-3 max-h-60 overflow-y-auto rounded bg-lift p-3 text-sm text-subtle" dangerouslySetInnerHTML={{ __html: render(m.passage) }} />}
          <Shots images={extraShots(m)} />
          {m.stem ? <div className="card-body text-prose" dangerouslySetInnerHTML={{ __html: render(m.stem) }} /> : <p className="whitespace-pre-wrap text-prose">{m.question}</p>}
          {choices.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {choices.map((c, k) => {
                const isAns = shown && m.answer === k;
                const wrong = shown && picked === k && m.answer !== k;
                return (
                  <li key={k}>
                    <button
                      disabled={shown}
                      onClick={() => {
                        setPicked(k);
                        setShown(true);
                      }}
                      className={`w-full rounded border px-3 py-2 text-left text-sm ${
                        isAns ? "border-[#5fb877] bg-[#5fb877]/10 text-prose" : wrong ? "border-red-400/60 bg-red-400/10 text-prose" : picked === k ? "border-accent" : "border-line text-subtle hover:border-faint"
                      }`}
                    >
                      <span className="mr-2 text-faint">{LETTERS[k]}.</span>
                      <span className="card-body" dangerouslySetInnerHTML={{ __html: render(c) }} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {m.stem && m.question && m.question !== m.stem && <p className="mt-3 text-xs text-faint">Your note: {m.question}</p>}

          {!shown ? (
            <button onClick={() => setShown(true)} className={`${btnCls} mt-4 w-full py-2.5`}>
              Show answer <span className="text-faint">(space)</span>
            </button>
          ) : (
            <div className="mt-4 space-y-3 border-t border-line pt-4">
              {m.explanation && (
                <div>
                  <p className={labelCls}>Explanation</p>
                  <div className="card-body mt-1 text-sm text-subtle" dangerouslySetInnerHTML={{ __html: render(m.explanation) }} />
                </div>
              )}
              <div>
                <p className={labelCls}>Your takeaway</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-prose">{m.takeaway || "—"}</p>
              </div>
              <p className="text-xs text-faint">
                Missed on {niceDate(m.date)} · {MISTAKE_REASONS.find((r) => r.id === m.reason)?.label ?? m.reason}
                {m.source && ` · ${m.source}`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => grade(false)} disabled={busy} className={`${quietBtnCls} py-2.5`}>
                  Missed it <span className="text-faint">(1)</span>
                </button>
                <button onClick={() => grade(true)} disabled={busy} className={`${btnCls} py-2.5`}>
                  Got it <span className="text-faint">(2)</span>
                </button>
              </div>
            </div>
          )}
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
