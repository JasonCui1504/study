"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isStudy, KIND_LABELS, type TaskKind } from "../../../lib/planner";
import type { Task } from "../../../lib/queries";
import { sectionShort, SECTIONS, GENERAL_COLOR } from "../../../lib/sections";
import { zoneName } from "../../../lib/zone";
import { addDays, clock, hm, localDate, niceDate, weekStart } from "../../../lib/time";
import RebuildPlan from "../../components/RebuildPlan";
import TaskList from "../../components/TaskList";
import { api, btnCls, errMsg, ghostCls, inputCls, quietBtnCls } from "../../ui";
import TaskForm from "./TaskForm";
import ZoneDialog, { type ZoneUndo } from "./ZoneDialog";
import { itemCounts } from "../../../lib/checklist";
import BalancePanel from "./BalancePanel";
import ClearSchedule from "./ClearSchedule";
import BlockPalette, { paletteDrag } from "./BlockPalette";
import { analyzeWeek } from "../../../lib/balance";
import { blockBackground, blockColor, type BlockTemplate } from "../../../lib/blocks";

type View = "month" | "week" | "agenda";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOUR_PX = 44;
const FIRST_HOUR = 5;
const LAST_HOUR = 24;
const SNAP = 15;

/** First start time on a day where `dur` minutes fit, from the study-day start, skipping blocks already there. */
function firstFree(list: Task[], dur: number, from: number): number {
  let at = from;
  for (const t of list.filter((x) => x.start_min != null).sort((a, b) => a.start_min! - b.start_min!)) {
    if (at + dur <= t.start_min!) break;
    at = Math.max(at, t.start_min! + t.duration_min);
  }
  return Math.min(at, 23 * 60);
}

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export default function ScheduleClient({
  tasks: initial,
  today,
  examDate,
  dayStart,
  blocks,
  weeklyHours,
  daysOff,
  forTopic,
  zone,
  blocksZone,
}: {
  tasks: Task[];
  today: string;
  examDate: string | null;
  dayStart: number;
  blocks: BlockTemplate[];
  weeklyHours: number;
  daysOff: string[];
  /** Open a new block for this topic straight away (from "Schedule it" on Weak areas). */
  forTopic?: { id: string; section: string } | null;
  zone: string;
  /** Set when upcoming blocks were made in another time zone and haven't been adjusted. */
  blocksZone: string;
}) {
  const router = useRouter();
  const [tasks, setTasks] = useState(initial);
  const [prev, setPrev] = useState(initial);
  if (initial !== prev) {
    setPrev(initial);
    setTasks(initial);
  }
  // Until a view is picked, narrow screens get the agenda and wider ones the week.
  const [picked, setView] = useState<View | null>(null);
  const narrow = useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    () => window.innerWidth < 640,
    () => false
  );
  const view: View = picked ?? (narrow ? "agenda" : "week");
  const [cursor, setCursor] = useState(today); // any date inside the shown month/week
  const [editing, setEditing] = useState<(Partial<Task> & { date: string }) | null>(() =>
    forTopic
      ? { date: today, start_min: null, duration_min: 60, section: forTopic.section, topic_id: forTopic.id, kind: forTopic.section === "cars" ? "cars" : "content" }
      : null
  );
  const [selected, setSelected] = useState<string | null>(today);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState<Task | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [repeatWeeks, setRepeatWeeks] = useState("");
  const armedBlock = blocks.find((b) => b.key === armed) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setArmed(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const byDate = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return m;
  }, [tasks]);

  /** Optimistic move/resize, then save. */
  async function update(id: number, patch: Partial<Task>) {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      await api(`tasks/${id}`, "PATCH", patch);
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setTasks(initial);
    }
  }

  /** Dropped on the trash can: gone at once, with a few seconds to undo. */
  async function remove(t: Task) {
    setTasks((ts) => ts.filter((x) => x.id !== t.id));
    setError("");
    try {
      await api(`tasks/${t.id}`, "DELETE");
      setDeleted(t);
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setTasks(initial);
    }
  }

  async function undoClear() {
    if (!cleared) return;
    setError("");
    try {
      await api("tasks/clear", "PUT", { tasks: cleared });
      setCleared(null);
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function undoDelete() {
    const t = deleted;
    if (!t) return;
    setDeleted(null);
    setTasks((ts) => [...ts, t]);
    try {
      const { id } = await api<{ id: number }>("tasks", "POST", {
        title: t.title,
        date: t.date,
        start_min: t.start_min,
        duration_min: t.duration_min,
        kind: t.kind,
        section: t.section,
        topic_id: t.topic_id,
        notes: t.notes,
      });
      if (t.done && id) await api(`tasks/${id}`, "PATCH", { done: 1 });
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), 8000);
    return () => clearTimeout(timer);
  }, [deleted]);

  /** Puts a block on the calendar: at `start`, or at the day's first free time when no time is given. */
  async function place(key: string, date: string, start: number | null) {
    const b = blocks.find((x) => x.key === key);
    if (!b) return;
    const at = start ?? (b.kind === "work" ? 9 * 60 : firstFree(byDate.get(date) ?? [], b.duration_min, dayStart));
    const temp: Task = { id: -Date.now(), date, start_min: at, duration_min: b.duration_min, title: b.name, kind: b.kind, section: b.section, topic_id: null, notes: b.notes, done: 0, auto: 0 };
    setTasks((ts) => [...ts, temp]);
    setError("");
    try {
      await api("tasks", "POST", { title: b.name, date, start_min: at, duration_min: b.duration_min, kind: b.kind, section: b.section, notes: b.notes });
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
      setTasks((ts) => ts.filter((t) => t.id !== temp.id));
    }
  }

  const [zoning, setZoning] = useState(false);
  const [zoned, setZoned] = useState<ZoneUndo | null>(null);

  async function undoZone() {
    if (!zoned) return;
    setError("");
    try {
      await api("tasks/zone", "PUT", zoned);
      setZoned(null);
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  const [clearing, setClearing] = useState(false);
  /** What "Clear all" just removed, for Undo. */
  const [cleared, setCleared] = useState<Task[] | null>(null);

  async function weekAction(action: "repeat" | "clear") {
    const start = weekStart(cursor);
    setError("");
    try {
      if (action === "clear") {
        if (!confirm("Remove every unfinished block in this week (WORK included)?")) return;
        await api("tasks/week", "POST", { action, start });
      } else {
        const weeks = Number(repeatWeeks);
        if (!weeks) return;
        const r = await api<{ added: number }>("tasks/week", "POST", { action, start, weeks });
        setError(`Copied ${r.added} blocks onto the next ${weeks} week${weeks === 1 ? "" : "s"}.`);
        setRepeatWeeks("");
      }
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  // Balance check for the week on screen (month view: the selected day's week).
  const focusWeek = weekStart(view === "month" ? (selected ?? cursor) : view === "week" ? cursor : today);
  const balance = useMemo(
    () => analyzeWeek({ tasks, weekStart: focusWeek, today, examDate, weeklyHours, daysOff }),
    [tasks, focusWeek, today, examDate, weeklyHours, daysOff]
  );
  const upcoming = useMemo(() => {
    const out = [];
    const first = weekStart(today);
    for (let i = 0; i < 8; i++) {
      const start = addDays(first, i * 7);
      if (examDate && start > examDate) break;
      const b = analyzeWeek({ tasks, weekStart: start, today, examDate, weeklyHours, daysOff });
      out.push({ start, worst: b.issues[0]?.level ?? null, count: b.issues.length, study: b.study });
    }
    return out;
  }, [tasks, today, examDate, weeklyHours, daysOff]);

  const hasPlan = tasks.some((t) => t.auto);
  const title =
    view === "month"
      ? new Date(cursor + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
      : view === "week"
        ? `Week of ${niceDate(weekStart(cursor), { month: "short", day: "numeric" })}`
        : "Upcoming";
  const step = (by: number) =>
    setCursor(view === "month" ? shiftMonth(cursor.slice(0, 7), by) + "-01" : addDays(cursor, by * 7));

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <BlockPalette blocks={blocks} armed={armed} onArm={setArmed} />
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-medium text-prose">Schedule</h1>
        <div className="flex rounded border border-line p-0.5">
          {(["month", "week", "agenda"] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded px-2.5 py-1 text-xs capitalize ${view === v ? "bg-lift text-prose" : "text-faint hover:text-subtle"}`}>
              {v}
            </button>
          ))}
        </div>
        {view !== "agenda" && (
          <div className="flex items-center gap-1">
            <button onClick={() => step(-1)} className="rounded px-2 text-xl text-faint hover:text-prose" aria-label="Previous">
              ‹
            </button>
            <span className="min-w-[9rem] text-center text-sm text-prose">{title}</span>
            <button onClick={() => step(1)} className="rounded px-2 text-xl text-faint hover:text-prose" aria-label="Next">
              ›
            </button>
            <button onClick={() => setCursor(today)} className="ml-1 rounded border border-line px-2 py-0.5 text-xs text-subtle hover:text-prose">
              Today
            </button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {view === "week" && (
            <>
              <select value={repeatWeeks} onChange={(e) => setRepeatWeeks(e.target.value)} className={`${inputCls} py-1 text-xs`} title="Copy this week's blocks (WORK included) forward">
                <option value="">Repeat this week…</option>
                {[1, 2, 3, 4, 6, 8, 12].map((n) => (
                  <option key={n} value={n}>
                    onto the next {n} week{n === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
              {repeatWeeks && (
                <button onClick={() => weekAction("repeat")} className={quietBtnCls}>
                  Copy
                </button>
              )}
              <button onClick={() => weekAction("clear")} className="text-xs text-faint hover:text-red-400" title="Remove this week's unfinished blocks">
                Clear week
              </button>
            </>
          )}
          {tasks.length > 0 && (
            <button onClick={() => setClearing(true)} className="text-xs text-faint hover:text-red-400" title="Empty the whole schedule">
              Clear all
            </button>
          )}
          <button onClick={() => setEditing({ date: selected ?? today, start_min: dayStart, duration_min: 60 })} className={btnCls}>
            + Add block
          </button>
          <RebuildPlan
            quiet
            label={hasPlan ? "Auto-plan: rebuild" : "Auto-plan"}
            confirmText={
              hasPlan
                ? "Rebuild the automatic plan from today? Its unfinished blocks are spread out again; done blocks and ones you added or moved stay."
                : "Fill your schedule from today to the exam with automatically planned blocks (content review, practice, CARS, flashcards)? Blocks you added stay."
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-subtle">
        {SECTIONS.map((s) => (
          <span key={s.id} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.short}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: GENERAL_COLOR }} />
          General (cards, full-lengths)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm" style={{ background: blockBackground({ kind: "work", section: "" }) }} />
          Work (not study time)
        </span>
        <span className="ml-auto flex flex-wrap gap-x-4 text-faint">
          <button onClick={() => setZoning(true)} className="underline decoration-line underline-offset-2 hover:text-prose" title="Adjust blocks made in another time zone">
            Times in <span suppressHydrationWarning>{zoneName(zone)}</span>
          </button>
          {examDate && <span>Exam {niceDate(examDate)}</span>}
        </span>
      </div>

      {blocksZone && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-[#d95926]/50 bg-[#d95926]/10 px-4 py-2.5 text-sm text-prose">
          <span className="min-w-0 flex-1 basis-64">
            You&apos;re on <span suppressHydrationWarning>{zoneName(zone)}</span> now, but your blocks were made in <span suppressHydrationWarning>{zoneName(blocksZone)}</span>.
          </span>
          <button onClick={() => setZoning(true)} className={btnCls}>
            Adjust times
          </button>
        </div>
      )}
      {zoning && (
        <ZoneDialog
          tasks={tasks}
          today={blocksZone ? localDate(new Date(), blocksZone) : today}
          zone={zone}
          blocksZone={blocksZone}
          onClose={() => setZoning(false)}
          onDone={(undo) => {
            setZoning(false);
            setZoned(undo);
            router.refresh();
          }}
        />
      )}
      {zoned && (
        <p role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-subtle">
          {zoned.before.length ? `Moved ${zoned.before.length.toLocaleString()} ${zoned.before.length === 1 ? "block" : "blocks"}.` : "Kept every block's time."}
          <button onClick={undoZone} className={quietBtnCls}>
            Undo
          </button>
          <button onClick={() => setZoned(null)} className={`${ghostCls} ml-auto`}>
            Dismiss
          </button>
        </p>
      )}

      {armedBlock && (
        <div className="sticky top-[7.5rem] z-30 flex flex-wrap items-center gap-2 rounded-lg border border-accent bg-accent-dim/90 px-3 py-2 text-sm text-prose backdrop-blur lg:top-20">
          <span className="h-3 w-3 rounded-sm" style={{ background: blockColor(armedBlock) }} />
          Placing <strong>{armedBlock.name}</strong>: {view === "agenda" ? "switch to Week or Month, then tap" : view === "week" ? "tap a time" : "tap a day"} to add it. Keep tapping to add more.
          <button onClick={() => setArmed(null)} className="ml-auto rounded border border-line px-2 py-0.5 text-xs text-subtle hover:text-prose">
            Done (Esc)
          </button>
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
      {clearing && (
        <ClearSchedule
          tasks={tasks}
          today={today}
          onClose={() => setClearing(false)}
          onCleared={(removed) => {
            setClearing(false);
            setCleared(removed);
            router.refresh();
          }}
        />
      )}
      {cleared && (
        <p role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-subtle">
          Cleared {cleared.length.toLocaleString()} {cleared.length === 1 ? "block" : "blocks"}.
          <button onClick={undoClear} className={quietBtnCls}>
            Undo
          </button>
          <button onClick={() => setCleared(null)} className={`${ghostCls} ml-auto`}>
            Dismiss
          </button>
        </p>
      )}
      {!tasks.length && (
        <p className="rounded-lg border border-line bg-surface p-4 text-sm text-faint">
          {examDate ? "No plan yet. Build one, or add tasks by hand." : "Set your exam date and weekly hours in Settings, then build your plan."}
        </p>
      )}

      {view === "month" && (
        <MonthView
          month={cursor.slice(0, 7)}
          today={today}
          examDate={examDate}
          byDate={byDate}
          selected={selected}
          onSelect={setSelected}
          onOpen={(t) => setEditing(t)}
          onMove={(id, date) => update(id, { date })}
          onDelete={remove}
          onDropBlock={(key, date) => place(key, date, null)}
          armed={armed}
        />
      )}
      {view === "week" && (
        <WeekView
          start={weekStart(cursor)}
          today={today}
          examDate={examDate}
          byDate={byDate}
          dayStart={dayStart}
          onOpen={(t) => setEditing(t)}
          onNew={(date, start_min) => (armed ? place(armed, date, start_min) : setEditing({ date, start_min, duration_min: 60 }))}
          onChange={update}
          onDelete={remove}
          onDropBlock={(key, date, start) => place(key, date, start)}
          armed={!!armed}
        />
      )}
      {view === "agenda" && <Agenda today={today} byDate={byDate} onOpen={(t) => setEditing(t)} />}

      {view === "month" && selected && (
        <section className="rounded-lg border border-line bg-surface p-4">
          <div className="mb-1 flex items-center">
            <h2 className="text-sm font-medium text-prose">{niceDate(selected, { weekday: "long", month: "long", day: "numeric" })}</h2>
            <button onClick={() => setEditing({ date: selected, start_min: dayStart, duration_min: 60 })} className={`${ghostCls} ml-auto`}>
              + add block
            </button>
          </div>
          <TaskList tasks={byDate.get(selected) ?? []} sessionOpen={false} empty="Nothing planned. A rest day!" />
        </section>
      )}

      <BalancePanel
        balance={balance}
        weekLabel={`Week of ${niceDate(focusWeek, { month: "short", day: "numeric" })}`}
        upcoming={upcoming}
        onFix={(f) => place(f.block, f.date, null)}
        onPickWeek={(start) => {
          setCursor(start);
          setSelected(start);
          if (view === "agenda") setView("week");
        }}
      />

      {editing && (
        <TaskForm
          task={editing}
          onClose={() => {
            setEditing(null);
            // Drop ?topic= so a reload doesn't open the form again.
            if (forTopic) window.history.replaceState(null, "", "/schedule");
          }}
        />
      )}
      {deleted && (
        <div className="animate-fade-up fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-full border border-line bg-surface px-5 py-3 text-sm text-prose shadow-lg">
          <span className="max-w-[60vw] truncate">Deleted “{deleted.title}”</span>
          <button onClick={undoDelete} className="font-medium text-accent hover:text-prose">
            Undo
          </button>
        </div>
      )}
    </div>
    </div>
  );
}

function Chip({ t, onOpen, draggable, onDrag }: { t: Task; onOpen: (t: Task) => void; draggable?: boolean; onDrag?: (t: Task | null) => void }) {
  const color = blockColor(t);
  return (
    <button
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/task", String(t.id));
        onDrag?.(t);
      }}
      onDragEnd={() => onDrag?.(null)}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(t);
      }}
      title={`${t.title} · ${hm(t.duration_min)}`}
      className={`flex w-full items-center gap-1 truncate rounded-sm px-1 py-px text-left text-[10px] leading-4 text-prose ${t.done ? "opacity-45 line-through" : ""}`}
      style={{ background: blockBackground(t, "33"), borderLeft: `2px solid ${color}` }}
    >
      <span className="truncate">{t.kind === "exam" ? "🎯 " : ""}{t.title}</span>
      {itemCounts(t.notes).total > 0 && <span className="ml-auto shrink-0 text-faint">{itemCounts(t.notes).done}/{itemCounts(t.notes).total}</span>}
    </button>
  );
}

/**
 * The drop target for deleting: slides up at the bottom of the screen while a
 * block is being dragged. Week view tests the pointer against `trashRef`
 * itself; month view's HTML drag-and-drop uses the drop handlers here.
 */
function Trash({ hot, trashRef, onDrop, onHot }: { hot: boolean; trashRef?: React.Ref<HTMLDivElement>; onDrop?: (id: number) => void; onHot?: (hot: boolean) => void }) {
  return (
    <div
      ref={trashRef}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("text/task")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onHot?.(true);
      }}
      onDragLeave={() => onHot?.(false)}
      onDrop={(e) => {
        e.preventDefault();
        onHot?.(false);
        const id = Number(e.dataTransfer.getData("text/task"));
        if (id) onDrop?.(id);
      }}
      className={`animate-fade-up fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border-2 border-dashed px-8 py-5 text-sm shadow-xl transition-all duration-150 ${
        hot ? "scale-110 border-[#d95926] bg-[#4a1d0e] text-prose" : "border-[#d95926]/60 bg-surface text-subtle"
      }`}
    >
      <svg viewBox="0 0 24 24" className={`h-7 w-7 transition-transform ${hot ? "-rotate-12 text-[#ff7a45]" : "text-[#d95926]"}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
      </svg>
      {hot ? "Release to delete" : "Drop here to delete"}
    </div>
  );
}

function MonthView({
  month,
  today,
  examDate,
  byDate,
  selected,
  onSelect,
  onOpen,
  onMove,
  onDelete,
  onDropBlock,
  armed,
}: {
  month: string;
  today: string;
  examDate: string | null;
  byDate: Map<string, Task[]>;
  selected: string | null;
  onSelect: (d: string) => void;
  onOpen: (t: Task) => void;
  onMove: (id: number, date: string) => void;
  onDelete: (t: Task) => void;
  onDropBlock: (key: string, date: string) => void;
  armed: string | null;
}) {
  const first = `${month}-01`;
  const gridStart = weekStart(first);
  const next = shiftMonth(month, 1) + "-01";
  const weeks = Math.ceil((Date.parse(next) - Date.parse(gridStart)) / 86_400_000 / 7);
  const [over, setOver] = useState<string | null>(null);
  const [held, setHeld] = useState<Task | null>(null);
  const [trashHot, setTrashHot] = useState(false);

  return (
    <section className="rounded-lg border border-line bg-surface p-2 sm:p-3">
      <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-faint">
        {WEEKDAYS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 border-t border-l border-line">
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const d = addDays(gridStart, i);
          const list = byDate.get(d) ?? [];
          const mins = list.filter((t) => isStudy(t.kind)).reduce((a, t) => a + t.duration_min, 0);
          const other = d.slice(0, 7) !== month;
          return (
            <div
              key={d}
              onClick={() => (armed ? onDropBlock(armed, d) : onSelect(d))}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(d);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const block = e.dataTransfer.getData("text/block");
                if (block) return onDropBlock(block, d);
                const id = Number(e.dataTransfer.getData("text/task"));
                if (id) onMove(id, d);
              }}
              className={`min-h-[92px] cursor-pointer border-r border-b border-line p-1 transition-colors ${
                over === d ? "bg-accent/25" : selected === d ? "bg-lift" : other ? "bg-canvas/40" : "hover:bg-lift/40"
              } ${d === examDate ? "ring-1 ring-inset ring-[#d55181]" : ""}`}
            >
              <div className="mb-0.5 flex items-center text-[11px]">
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 tabular-nums ${
                    d === today ? "bg-accent text-prose" : other ? "text-faint/60" : "text-faint"
                  }`}
                >
                  {Number(d.slice(8))}
                </span>
                {mins > 0 && <span className="ml-auto hidden text-[10px] text-faint sm:inline">{hm(mins)}</span>}
              </div>
              <div className="hidden space-y-px sm:block">
                {list.slice(0, 4).map((t) => (
                  <Chip key={t.id} t={t} onOpen={onOpen} draggable onDrag={setHeld} />
                ))}
                {list.length > 4 && <p className="px-1 text-[10px] text-faint">+{list.length - 4} more</p>}
              </div>
              {/* Phones: one dot per task. */}
              <div className="flex flex-wrap gap-0.5 sm:hidden">
                {list.slice(0, 8).map((t) => (
                  <span key={t.id} className={`h-1.5 w-1.5 rounded-full ${t.done ? "opacity-40" : ""}`} style={{ background: blockColor(t) }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {held && (
        <Trash
          hot={trashHot}
          onHot={setTrashHot}
          onDrop={() => {
            onDelete(held);
            setHeld(null);
          }}
        />
      )}
      <p className="mt-2 text-[11px] text-faint">
        Drag a block from the left onto a day to add it · drag a task to another day to move it, or onto the trash to delete it · tap a day to see its tasks
      </p>
    </section>
  );
}

type Drag = { id: number; mode: "move" | "resize"; x0: number; y0: number; dx: number; dy: number; moved: boolean; colW: number; overTrash?: boolean };

function layout(list: Task[]) {
  // Side-by-side lanes for overlapping blocks.
  const timed = list.filter((t) => t.start_min != null).sort((a, b) => a.start_min! - b.start_min! || b.duration_min - a.duration_min);
  const ends: number[] = [];
  const placed = timed.map((t) => {
    let lane = ends.findIndex((e) => e <= t.start_min!);
    if (lane === -1) {
      lane = ends.length;
      ends.push(0);
    }
    ends[lane] = t.start_min! + t.duration_min;
    return { t, lane };
  });
  return { placed, lanes: Math.max(1, ends.length) };
}

function WeekView({
  start,
  today,
  examDate,
  byDate,
  dayStart,
  onOpen,
  onNew,
  onChange,
  onDelete,
  onDropBlock,
  armed,
}: {
  start: string;
  today: string;
  examDate: string | null;
  byDate: Map<string, Task[]>;
  dayStart: number;
  onOpen: (t: Task) => void;
  onNew: (date: string, start_min: number) => void;
  onChange: (id: number, patch: Partial<Task>) => void;
  onDelete: (t: Task) => void;
  onDropBlock: (key: string, date: string, start: number) => void;
  armed: boolean;
}) {
  // Where a block dragged in from the palette would land (drawn as a preview).
  const [ghost, setGhost] = useState<{ col: number; start: number; block: BlockTemplate } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const trashRef = useRef<HTMLDivElement>(null);
  const [nowMin, setNowMin] = useState<number | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  // Starts at 5 AM, or earlier when a block that week does.
  const firstHour = Math.min(FIRST_HOUR, ...days.flatMap((d) => (byDate.get(d) ?? []).map((t) => (t.start_min == null ? FIRST_HOUR : Math.floor(t.start_min / 60)))));

  // The grid's scrollbar narrows its columns; pad the header rows by the same
  // width so day labels stay centred over their columns.
  const [gutter, setGutter] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setGutter(el.offsetWidth - el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: Math.max(0, (dayStart / 60 - firstHour - 0.5) * HOUR_PX) });
  }, [dayStart, firstHour]);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);

  // While a block is held, stop the browser from painting a text selection
  // across the page as the pointer travels outside the calendar.
  const dragging = drag != null;
  useEffect(() => {
    if (!dragging) return;
    window.getSelection()?.removeAllRanges();
    const prev = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.userSelect = prev;
    };
  }, [dragging]);

  useEffect(() => {
    const clear = () => setGhost(null);
    window.addEventListener("palette:dragend", clear);
    return () => window.removeEventListener("palette:dragend", clear);
  }, []);

  /** The day column and snapped start time under the pointer, for a block of `duration` minutes. */
  function slotAt(e: React.DragEvent<HTMLElement>, duration: number) {
    const r = e.currentTarget.getBoundingClientRect();
    const col = Math.min(6, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 7)));
    // The block starts in the 15-minute slot under the pointer.
    const raw = firstHour * 60 + Math.floor((((e.clientY - r.top) / HOUR_PX) * 60) / SNAP) * SNAP;
    const start = Math.min(LAST_HOUR * 60 - Math.min(duration, (LAST_HOUR - firstHour) * 60), Math.max(firstHour * 60, raw));
    return { col, start };
  }

  const colWidth = (el: HTMLElement) => (el.closest("[data-cols]")?.getBoundingClientRect().width ?? 700) / 7;
  const snap = (px: number) => Math.round((px / HOUR_PX) * 60 / SNAP) * SNAP;

  function preview(t: Task): { date: string; start: number; duration: number } {
    if (!drag || drag.id !== t.id || !drag.moved) return { date: t.date, start: t.start_min!, duration: t.duration_min };
    if (drag.mode === "resize") return { date: t.date, start: t.start_min!, duration: Math.max(SNAP, t.duration_min + snap(drag.dy)) };
    const dayShift = Math.round(drag.dx / drag.colW);
    const s = Math.min(LAST_HOUR * 60 - SNAP, Math.max(firstHour * 60, t.start_min! + snap(drag.dy)));
    const idx = Math.min(6, Math.max(0, days.indexOf(t.date) + dayShift));
    return { date: days[idx], start: s, duration: t.duration_min };
  }

  function finish(t: Task) {
    if (!drag) return;
    if (!drag.moved) {
      setDrag(null);
      onOpen(t);
      return;
    }
    setDrag(null);
    if (drag.mode === "move" && drag.overTrash) return onDelete(t);
    const p = preview(t);
    if (drag.mode === "resize") onChange(t.id, { duration_min: p.duration });
    else if (p.date !== t.date || p.start !== t.start_min) onChange(t.id, { date: p.date, start_min: p.start });
  }

  const all = days.flatMap((d) => byDate.get(d) ?? []);
  const untimed = days.map((d) => (byDate.get(d) ?? []).filter((t) => t.start_min == null));
  const hours = Array.from({ length: LAST_HOUR - firstHour }, (_, i) => firstHour + i);

  return (
    <section className="select-none overflow-hidden rounded-lg border border-line bg-surface">
      <div className="grid grid-cols-[44px_1fr] border-b border-line" style={{ paddingRight: gutter }}>
        <div />
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = byDate.get(d) ?? [];
            const mins = list.filter((t) => isStudy(t.kind)).reduce((a, t) => a + t.duration_min, 0);
            return (
              <div key={d} className={`border-l border-line px-1 py-1.5 text-center ${d === examDate ? "bg-[#d55181]/15" : ""}`}>
                <p className="text-[10px] uppercase tracking-wider text-faint">{niceDate(d, { weekday: "short" })}</p>
                <p className={`mx-auto mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm tabular-nums ${d === today ? "bg-accent text-prose" : "text-subtle"}`}>
                  {Number(d.slice(8))}
                </p>
                <p className="text-[10px] text-faint">{mins ? hm(mins) : " "}</p>
              </div>
            );
          })}
        </div>
      </div>
      {untimed.some((u) => u.length) && (
        <div className="grid grid-cols-[44px_1fr] border-b border-line" style={{ paddingRight: gutter }}>
          <div className="py-1 pr-1 text-right text-[9px] text-faint">all day</div>
          <div className="grid grid-cols-7">
            {untimed.map((list, i) => (
              <div key={i} className="space-y-px border-l border-line p-0.5">
                {list.map((t) => (
                  <Chip key={t.id} t={t} onOpen={onOpen} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      <div ref={scroller} className="relative max-h-[68vh] overflow-y-auto">
        <div className="grid grid-cols-[44px_1fr]">
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h, i) => (
              <span key={h} className="absolute right-1 -translate-y-1/2 text-[9px] text-faint" style={{ top: i * HOUR_PX }}>
                {i ? clock(h * 60).replace(":00", "") : ""}
              </span>
            ))}
          </div>
          <div
            data-cols
            className="relative grid select-none grid-cols-7"
            style={{ height: hours.length * HOUR_PX }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("text/block")) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              const block = paletteDrag.block;
              if (!block) return;
              const { col, start } = slotAt(e, block.duration_min);
              if (!ghost || ghost.col !== col || ghost.start !== start || ghost.block !== block) setGhost({ col, start, block });
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setGhost(null);
            }}
            onDrop={(e) => {
              const key = e.dataTransfer.getData("text/block");
              const shown = ghost;
              setGhost(null);
              if (!key) return;
              e.preventDefault();
              // Land exactly where the preview was showing.
              const { col, start } = shown ?? slotAt(e, paletteDrag.block?.duration_min ?? 60);
              onDropBlock(key, days[col], start);
            }}
            onPointerMove={(e) => {
              if (!drag) return;
              const r = trashRef.current?.getBoundingClientRect();
              const overTrash = !!r && e.clientX >= r.left - 12 && e.clientX <= r.right + 12 && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
              setDrag({ ...drag, dx: e.clientX - drag.x0, dy: e.clientY - drag.y0, moved: drag.moved || Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 4, overTrash });
            }}
          >
            {hours.map((h, i) => (
              <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/60" style={{ top: i * HOUR_PX }} />
            ))}
            {days.map((d) => (
              <div
                key={d}
                className={`relative border-l border-line ${ghost && days[ghost.col] === d ? "bg-accent/10" : ""} ${armed ? "cursor-copy hover:bg-accent/10" : ""}`}
                onClick={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                  onNew(d, firstHour * 60 + Math.floor(((y / HOUR_PX) * 60) / (armed ? SNAP : 30)) * (armed ? SNAP : 30));
                }}
              >
                {d === today && nowMin != null && nowMin >= firstHour * 60 && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-[#d95926]" style={{ top: ((nowMin - firstHour * 60) / 60) * HOUR_PX }} />
                )}
              </div>
            ))}
            {ghost && (
              <div
                className="pointer-events-none absolute z-40 overflow-hidden rounded-[3px] px-1.5 py-0.5 text-[10px] leading-tight text-prose shadow-lg ring-2 ring-accent"
                style={{
                  top: ((ghost.start - firstHour * 60) / 60) * HOUR_PX,
                  height: Math.max(16, (ghost.block.duration_min / 60) * HOUR_PX - 2),
                  left: `calc(${(ghost.col / 7) * 100}% + 1px)`,
                  width: `calc(${100 / 7}% - 3px)`,
                  background: blockBackground(ghost.block, "cc"),
                  borderLeft: `3px solid ${blockColor(ghost.block)}`,
                }}
              >
                <p className="truncate font-medium">{ghost.block.name}</p>
                <p className="truncate text-subtle">
                  {clock(ghost.start)}–{clock(ghost.start + ghost.block.duration_min)}
                </p>
              </div>
            )}
            {/* Blocks are laid over the columns so they can be dragged across days. */}
            {days.map((d, di) => {
              const { placed, lanes } = layout(byDate.get(d) ?? []);
              return placed.map(({ t, lane }) => {
                const p = preview(t);
                const col = days.indexOf(p.date);
                const dragging = drag?.id === t.id && drag.moved;
                const color = blockColor(t);
                const top = ((p.start - firstHour * 60) / 60) * HOUR_PX;
                const height = Math.max(16, (p.duration / 60) * HOUR_PX - 2);
                return (
                  <div
                    key={t.id}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDrag({ id: t.id, mode: "move", x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, colW: colWidth(e.currentTarget) });
                    }}
                    onPointerUp={() => finish(t)}
                    className={`absolute z-10 cursor-grab touch-none overflow-hidden rounded-[3px] px-1.5 py-0.5 text-[10px] leading-tight text-prose ${
                      dragging ? `z-30 cursor-grabbing shadow-lg ${drag?.overTrash ? "opacity-40 ring-2 ring-[#d95926]" : "opacity-90"}` : ""
                    } ${t.done ? "opacity-45" : ""}`}
                    style={{
                      top,
                      height,
                      left: `calc(${(col / 7) * 100}% + ${dragging ? 2 : (lane / lanes) * (100 / 7)}${dragging ? "px" : "%"} + 1px)`,
                      width: dragging ? `calc(${100 / 7}% - 4px)` : `calc(${100 / 7 / lanes}% - 3px)`,
                      background: blockBackground(t),
                      borderLeft: `3px solid ${color}`,
                    }}
                    title={`${t.title}\n${clock(p.start)}–${clock(p.start + p.duration)} · ${KIND_LABELS[t.kind as TaskKind] ?? ""}`}
                    data-day={di}
                  >
                    <p className={`truncate font-medium ${t.done ? "line-through" : ""}`}>{t.title}</p>
                    {height > 30 && (
                      <p className="truncate text-faint">
                        {clock(p.start)} · {sectionShort(t.section)}
                        {itemCounts(t.notes).total > 0 && ` · ${itemCounts(t.notes).done}/${itemCounts(t.notes).total}`}
                      </p>
                    )}
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        e.preventDefault();
                        e.currentTarget.parentElement!.setPointerCapture(e.pointerId);
                        setDrag({ id: t.id, mode: "resize", x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, colW: colWidth(e.currentTarget) });
                      }}
                      className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                      aria-hidden
                    />
                  </div>
                );
              });
            })}
          </div>
        </div>
      </div>
      {drag?.mode === "move" && drag.moved && <Trash hot={!!drag.overTrash} trashRef={trashRef} />}
      <p className="border-t border-line px-3 py-2 text-[11px] text-faint">
        Drag blocks in from the left · drag a block to move it (or onto the trash to delete it), its bottom edge to resize · click empty space to add one · {all.length} blocks this week
      </p>
    </section>
  );
}

function Agenda({ today, byDate, onOpen }: { today: string; byDate: Map<string, Task[]>; onOpen: (t: Task) => void }) {
  const days = Array.from({ length: 21 }, (_, i) => addDays(today, i)).filter((d) => byDate.has(d));
  if (!days.length) return <p className="text-sm text-faint">Nothing in the next three weeks.</p>;
  return (
    <div className="space-y-4">
      {days.map((d) => {
        const list = byDate.get(d)!;
        return (
          <section key={d} className="rounded-lg border border-line bg-surface p-4">
            <h2 className="mb-2 flex items-baseline text-sm font-medium text-prose">
              {d === today ? "Today" : niceDate(d, { weekday: "long", month: "short", day: "numeric" })}
              <span className="ml-2 text-xs font-normal text-faint">
                {hm(list.filter((t) => isStudy(t.kind)).reduce((a, t) => a + t.duration_min, 0))}
              </span>
            </h2>
            <ul className="space-y-1">
              {list.map((t) => (
                <li key={t.id}>
                  <button onClick={() => onOpen(t)} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left hover:bg-lift/50">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: blockColor(t) }} />
                    <span className={`flex-1 truncate text-sm ${t.done ? "text-faint line-through" : "text-prose"}`}>{t.title}</span>
                    <span className="shrink-0 text-xs text-faint">
                      {itemCounts(t.notes).total > 0 && `${itemCounts(t.notes).done}/${itemCounts(t.notes).total} · `}
                      {t.start_min != null ? clock(t.start_min) : ""} · {hm(t.duration_min)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
