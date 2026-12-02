"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { topic } from "../../../lib/outline";
import { sectionColor, sectionShort, SECTIONS } from "../../../lib/sections";
import { addDays, niceDate } from "../../../lib/time";
import AccuracyBar from "../../components/AccuracyBar";
import Modal from "../../components/Modal";
import PracticeTabs from "../../components/PracticeTabs";
import SectionSelect from "../../components/SectionSelect";
import TopicSelect from "../../components/TopicSelect";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, panelCls, quietBtnCls } from "../../ui";

export type PracticeSet = {
  id: number;
  date: string;
  source: string;
  section: string;
  topic_id: string | null;
  total: number;
  correct: number;
  minutes: number | null;
  notes: string;
};

export type Tally = { section: string; topic_id: string | null; total: number; correct: number };

const sum = (rows: { total: number; correct: number }[]) => rows.reduce((a, r) => ({ total: a.total + r.total, correct: a.correct + r.correct }), { total: 0, correct: 0 });
const pct = (t: { total: number; correct: number }) => (t.total ? `${Math.round((t.correct / t.total) * 100)}%` : "—");

export default function PracticeClient({ sets, bank, today }: { sets: PracticeSet[]; bank: (Tally & { date: string })[]; today: string }) {
  const [editing, setEditing] = useState<Partial<PracticeSet> | null>(null);
  const all = [...sets, ...bank];
  const sectionOf = (r: Tally) => topic(r.topic_id)?.section ?? r.section;
  const week = sum(all.filter((r) => r.date > addDays(today, -7)));
  const prevWeek = sum(all.filter((r) => r.date <= addDays(today, -7) && r.date > addDays(today, -14)));
  const total = sum(all);

  // Accuracy by topic, weakest first, once there are at least 5 questions on it.
  const byTopic = new Map<string, { total: number; correct: number }>();
  for (const r of all) {
    if (!r.topic_id) continue;
    const t = byTopic.get(r.topic_id) ?? { total: 0, correct: 0 };
    t.total += r.total;
    t.correct += r.correct;
    byTopic.set(r.topic_id, t);
  }
  const topics = [...byTopic.entries()]
    .filter(([, t]) => t.total >= 5)
    .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
    .slice(0, 8);

  return (
    <div>
      <PracticeTabs />
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <h1 className="text-xl font-medium text-prose">Practice questions</h1>
            <p className="text-sm text-faint">
              Log question sets you do anywhere (UWorld, AAMC packs, books). Questions from the bank and passages in the CARS log count automatically.
            </p>
          </div>
          <button onClick={() => setEditing({ date: today })} className={btnCls}>
            + Log a set
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className={panelCls}>
            <p className={labelCls}>Last 7 days</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{week.total}</p>
            <p className="text-xs text-faint">
              questions{prevWeek.total ? ` · ${week.total >= prevWeek.total ? "▲" : "▼"} vs ${prevWeek.total}` : ""}
            </p>
          </div>
          <div className={panelCls}>
            <p className={labelCls}>Accuracy · 7d</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{pct(week)}</p>
            <p className="text-xs text-faint">{prevWeek.total ? `prior 7 days ${pct(prevWeek)}` : " "}</p>
          </div>
          <div className={panelCls}>
            <p className={labelCls}>All time</p>
            <p className="mt-1 text-xl tabular-nums text-prose sm:text-2xl">{pct(total)}</p>
            <p className="text-xs text-faint">{total.total} questions</p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
          <section className={panelCls}>
            <h2 className={labelCls}>By section</h2>
            <ul className="mt-3 space-y-3">
              {SECTIONS.map((s) => {
                const t = sum(all.filter((r) => sectionOf(r) === s.id));
                return (
                  <li key={s.id}>
                    <p className="mb-1 flex items-center gap-1.5 text-xs text-subtle">
                      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                      {s.short}
                      {s.id === "cars" && (
                        <Link href="/practice/cars" className="ml-auto text-faint hover:text-prose">
                          CARS log →
                        </Link>
                      )}
                    </p>
                    <AccuracyBar correct={t.correct} total={t.total} />
                  </li>
                );
              })}
            </ul>
          </section>
          <section className={panelCls}>
            <h2 className={labelCls}>Lowest-scoring topics</h2>
            <ul className="mt-3 space-y-2.5">
              {topics.map(([id, t]) => {
                const tp = topic(id);
                return (
                  <li key={id}>
                    <p className="mb-1 flex items-center gap-1.5 text-xs">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(tp?.section) }} />
                      <span className="truncate text-subtle">{tp?.name ?? id}</span>
                    </p>
                    <AccuracyBar correct={t.correct} total={t.total} />
                  </li>
                );
              })}
              {!topics.length && <li className="text-sm text-faint">Tag sets with a topic; topics show here once they have 5+ questions.</li>}
            </ul>
          </section>
        </div>

        <section className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] uppercase tracking-widest text-faint">
                <th className="px-4 py-2 font-normal">Date</th>
                <th className="px-2 py-2 font-normal">Set</th>
                <th className="px-2 py-2 text-right font-normal">Score</th>
                <th className="px-2 py-2 text-right font-normal">%</th>
                <th className="px-4 py-2 text-right font-normal">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sets.map((s) => {
                const t = topic(s.topic_id);
                return (
                  <tr key={s.id} onClick={() => setEditing(s)} className="cursor-pointer hover:bg-lift/40">
                    <td className="whitespace-nowrap px-4 py-2 text-faint">{niceDate(s.date)}</td>
                    <td className="px-2 py-2">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: sectionColor(s.section) }} />
                        <span className="text-prose">{s.source || sectionShort(s.section)}</span>
                      </span>
                      {t && <span className="block text-[11px] text-faint">{t.name}</span>}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-subtle">
                      {s.correct}/{s.total}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-prose">{Math.round((s.correct / s.total) * 100)}%</td>
                    <td className="px-4 py-2 text-right tabular-nums text-faint">{s.minutes ? `${s.minutes}m` : "—"}</td>
                  </tr>
                );
              })}
              {!sets.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-faint">
                    No sets logged yet. After each block of questions, log how many you got right.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      {editing && <SetForm set={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function SetForm({ set, onClose }: { set: Partial<PracticeSet>; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({
    date: set.date ?? "",
    source: set.source ?? "",
    section: set.section ?? "",
    topic_id: set.topic_id ?? "",
    total: set.total?.toString() ?? "",
    correct: set.correct?.toString() ?? "",
    minutes: set.minutes?.toString() ?? "",
    notes: set.notes ?? "",
  });
  const [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (set.id) await api(`practice-sets/${set.id}`, "PATCH", f);
      else await api("practice-sets", "POST", f);
      onClose();
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }
  return (
    <Modal title={set.id ? "Edit set" : "Log a practice set"} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={inputCls} />
          <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Source (e.g. UWorld B/B)" className={inputCls} />
          <SectionSelect value={f.section} onChange={(v) => setF({ ...f, section: v, topic_id: "" })} emptyLabel="Mixed" className="col-span-2" />
        </div>
        <TopicSelect value={f.topic_id} onChange={(v) => setF({ ...f, topic_id: v })} section={f.section || undefined} placeholder="No single topic" className="w-full" />
        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className={labelCls}>Questions</span>
            <input type="number" inputMode="numeric" min={1} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Correct</span>
            <input type="number" inputMode="numeric" min={0} value={f.correct} onChange={(e) => setF({ ...f, correct: e.target.value })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Minutes</span>
            <input type="number" inputMode="numeric" min={0} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} placeholder="—" className={`${inputCls} mt-1 w-full`} />
          </label>
        </div>
        <textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} placeholder="Notes (what tripped you up)" className={`${inputCls} w-full`} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex items-center gap-2">
          <button className={btnCls}>Save</button>
          <button type="button" onClick={onClose} className={quietBtnCls}>
            Cancel
          </button>
          {set.id && (
            <button
              type="button"
              onClick={async () => {
                if (!confirm("Delete this set?")) return;
                await api(`practice-sets/${set.id}`, "DELETE");
                onClose();
                router.refresh();
              }}
              className={`${ghostCls} ml-auto hover:text-red-400`}
            >
              Delete
            </button>
          )}
        </div>
        <p className="text-[11px] text-faint">Tag a topic when the set is on one; it feeds Weak areas and the study plan.</p>
      </form>
    </Modal>
  );
}
