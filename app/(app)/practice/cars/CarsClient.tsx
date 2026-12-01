"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { niceDate } from "../../../../lib/time";
import AccuracyBar from "../../../components/AccuracyBar";
import LineChart from "../../../components/LineChart";
import Modal from "../../../components/Modal";
import PracticeTabs from "../../../components/PracticeTabs";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, panelCls, quietBtnCls } from "../../../ui";

export type Passage = {
  id: number;
  date: string;
  source: string;
  title: string;
  discipline: string;
  questions: number;
  correct: number;
  seconds: number;
  notes: string;
};

const DISCIPLINES: Record<string, string> = { humanities: "Humanities", social_sciences: "Social sciences" };
// The real exam: 90 minutes for 9 passages / 53 questions, so 10 min a passage.
const TARGET_S = 600;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export default function CarsClient({ passages, today }: { passages: Passage[]; today: string }) {
  const [editing, setEditing] = useState<Partial<Passage> | null>(null);
  const timed = passages.filter((p) => p.seconds > 0);
  const recent = passages.slice(0, 15);
  const recentTimed = recent.filter((p) => p.seconds > 0);
  const tally = (ps: Passage[]) => ps.reduce((a, p) => ({ q: a.q + p.questions, c: a.c + p.correct }), { q: 0, c: 0 });
  const all = tally(passages);
  const last = tally(recent);
  const avgTime = (ps: Passage[]) => (ps.length ? ps.reduce((a, p) => a + p.seconds, 0) / ps.length : 0);

  // Accuracy per day, oldest first, for the trend line.
  const byDate = new Map<string, { q: number; c: number }>();
  for (const p of [...passages].reverse()) {
    const d = byDate.get(p.date) ?? { q: 0, c: 0 };
    d.q += p.questions;
    d.c += p.correct;
    byDate.set(p.date, d);
  }
  const trend = [...byDate.entries()].map(([date, d]) => ({ date, value: Math.round((d.c / d.q) * 100) }));

  return (
    <div>
      <PracticeTabs />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <h1 className="text-xl font-medium text-prose">CARS log</h1>
            <p className="text-sm text-faint">One entry per passage: how long it took and how many you got. Aim for about 10 minutes a passage.</p>
          </div>
          <button onClick={() => setEditing({ date: today, discipline: "humanities", questions: 6 })} className={btnCls}>
            + Log passage
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <div className={panelCls}>
            <p className={labelCls}>Last 15 passages</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{last.q ? `${Math.round((last.c / last.q) * 100)}%` : "—"}</p>
            <p className="text-xs text-faint">all time {all.q ? `${Math.round((all.c / all.q) * 100)}%` : "—"}</p>
          </div>
          <div className={panelCls}>
            <p className={labelCls}>Time per passage</p>
            <p className={`mt-1 text-xl tabular-nums sm:text-2xl ${avgTime(recentTimed) > TARGET_S * 1.1 ? "text-[#e7a46b]" : "text-prose"}`}>
              {recentTimed.length ? mmss(avgTime(recentTimed)) : "—"}
            </p>
            <p className="text-xs text-faint">target 10:00</p>
          </div>
          <div className={panelCls}>
            <p className={labelCls}>Passages</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{passages.length}</p>
            <p className="text-xs text-faint">{passages.filter((p) => p.date === today).length} today</p>
          </div>
          <div className={panelCls}>
            <p className={labelCls}>Over time</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{timed.filter((p) => p.seconds > TARGET_S * 1.2).length}</p>
            <p className="text-xs text-faint">passages over 12 min</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_2fr] [&>*]:min-w-0">
          <section className={panelCls}>
            <h2 className={labelCls}>By discipline</h2>
            <ul className="mt-3 space-y-3">
              {Object.entries(DISCIPLINES).map(([id, label]) => {
                const ps = passages.filter((p) => p.discipline === id);
                const t = tally(ps);
                const ts = ps.filter((p) => p.seconds > 0);
                return (
                  <li key={id}>
                    <p className="mb-1 flex text-xs text-subtle">
                      {label}
                      <span className="ml-auto text-faint">{ts.length ? `${mmss(avgTime(ts))} avg` : ""}</span>
                    </p>
                    <AccuracyBar correct={t.c} total={t.q} />
                  </li>
                );
              })}
            </ul>
          </section>
          <section className={panelCls}>
            <h2 className={`${labelCls} mb-2`}>Accuracy by day</h2>
            <LineChart points={trend} min={0} max={100} color="#c98500" height={140} label="CARS accuracy" format={(v) => `${v}%`} />
          </section>
        </div>

        <section className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-faint">
                <th className="px-4 py-2 font-normal">Date</th>
                <th className="px-2 py-2 font-normal">Passage</th>
                <th className="px-2 py-2 text-right font-normal">Score</th>
                <th className="px-4 py-2 text-right font-normal">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {passages.map((p) => (
                <tr key={p.id} onClick={() => setEditing(p)} className="cursor-pointer hover:bg-lift/40">
                  <td className="whitespace-nowrap px-4 py-2 text-faint">{niceDate(p.date)}</td>
                  <td className="px-2 py-2">
                    <span className="text-prose">{p.title || p.source || "Passage"}</span>
                    <span className="block text-[11px] text-faint">
                      {DISCIPLINES[p.discipline]}
                      {p.title && p.source ? ` · ${p.source}` : ""}
                    </span>
                  </td>
                  <td className={`px-2 py-2 text-right tabular-nums ${p.correct / p.questions < 0.6 ? "text-[#e7a46b]" : "text-subtle"}`}>
                    {p.correct}/{p.questions}
                  </td>
                  <td className={`px-4 py-2 text-right tabular-nums ${p.seconds > TARGET_S * 1.2 ? "text-[#e7a46b]" : "text-faint"}`}>{p.seconds ? mmss(p.seconds) : "—"}</td>
                </tr>
              ))}
              {!passages.length && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-faint">
                    No passages logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
      {editing && <PassageForm p={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PassageForm({ p, onClose }: { p: Partial<Passage>; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    date: p.date ?? "",
    source: p.source ?? "",
    title: p.title ?? "",
    discipline: p.discipline ?? "humanities",
    questions: p.questions?.toString() ?? "",
    correct: p.correct?.toString() ?? "",
    min: p.seconds ? String(Math.floor(p.seconds / 60)) : "",
    sec: p.seconds ? String(p.seconds % 60) : "",
    notes: p.notes ?? "",
  });
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (p.id) await api(`cars/${p.id}`, "PATCH", f);
      else await api("cars", "POST", f);
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }
  return (
    <Modal title={p.id ? "Edit passage" : "Log a CARS passage"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} />
          <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} className={inputCls}>
            {Object.entries(DISCIPLINES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Source (e.g. Jack Westin)" className={inputCls} />
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Passage topic" className={inputCls} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <label>
            <span className={labelCls}>Questions</span>
            <input type="number" inputMode="numeric" min={1} max={20} value={f.questions} onChange={(e) => setF({ ...f, questions: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Correct</span>
            <input type="number" inputMode="numeric" min={0} value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Min</span>
            <input type="number" inputMode="numeric" min={0} value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Sec</span>
            <input type="number" inputMode="numeric" min={0} max={59} value={f.sec} onChange={(e) => setF({ ...f, sec: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
        </div>
        <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} placeholder="What made it hard (author's tone, question types…)" className={`${inputCls} w-full`} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center gap-2">
          <button className={btnCls}>Save</button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
          {p.id && (
            <button
              type="button"
              onClick={async () => {
                if (!confirm("Delete this passage?")) return;
                await api(`cars/${p.id}`, "DELETE");
                onClose();
                router.refresh();
              }}
              className={`${ghostCls} ml-auto hover:text-red-400`}
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
