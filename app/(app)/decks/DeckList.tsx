"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { category } from "../../../lib/deck-topic";
import type { DeckSummary } from "../../../lib/decks";
import { setDecksSuspended } from "../../../lib/offline";
import { SECTIONS, sectionColor, sectionShort } from "../../../lib/sections";
import { errMsg, inputCls, labelCls, panelCls } from "../../ui";
import NewDeck from "./NewDeck";

const lower = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
/** Misses per card seen. */
const missRate = (d: DeckSummary) => (d.seen ? d.lapses / d.seen : 0);

const SORTS: { id: string; label: string; by: (a: DeckSummary, b: DeckSummary) => number }[] = [
  { id: "name", label: "Name", by: () => 0 },
  { id: "topic", label: "Topic", by: () => 0 },
  { id: "upload", label: "Uploaded file", by: () => 0 },
  { id: "due", label: "Most due", by: (a, b) => b.due - a.due },
  { id: "new", label: "Most new cards", by: (a, b) => b.fresh - a.fresh },
  { id: "missed", label: "Hardest (most missed)", by: (a, b) => missRate(b) - missRate(a) },
  { id: "stale", label: "Longest since studied", by: (a, b) => (a.last_review ?? "").localeCompare(b.last_review ?? "") },
  { id: "added", label: "Newest deck", by: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id },
  { id: "size", label: "Biggest", by: (a, b) => b.total - a.total },
];

type Group = { key: string; title: string; decks: DeckSummary[] };

function groupOf(d: DeckSummary, sort: string): { key: string; title: string } {
  if (sort === "upload") {
    const title = d.sources[0]?.label ?? "Empty decks";
    // Files first, then cards that weren't uploaded.
    return { key: `${d.sources[0]?.upload_id ? 0 : d.sources[0]?.unnamed ? 1 : 2}${title.toLowerCase()}`, title };
  }
  if (sort !== "topic") return { key: "", title: "" };
  const c = category(d.topic);
  const section = c?.section ?? d.section;
  const order = SECTIONS.findIndex((s) => s.id === section);
  const at = order === -1 ? 9 : order;
  return c ? { key: `${at}${c.id.padStart(4, "0")}`, title: `${c.id} · ${c.name}` } : { key: `${at}~`, title: `${sectionShort(section)} · several topics` };
}

// The sort is remembered on this device.
const SORT = "study:deck-sort";
const SORT_EVENT = "study:deck-sort";
function onSort(fn: () => void) {
  window.addEventListener(SORT_EVENT, fn);
  return () => window.removeEventListener(SORT_EVENT, fn);
}
function readSort() {
  try {
    const v = localStorage.getItem(SORT);
    return SORTS.some((s) => s.id === v) ? v! : "name";
  } catch {
    return "name";
  }
}

export default function DeckList({ decks }: { decks: DeckSummary[] }) {
  const router = useRouter();
  const sort = useSyncExternalStore(onSort, readSort, () => "name");
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("");
  const [show, setShow] = useState<"all" | "active" | "suspended">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const by = SORTS.find((s) => s.id === sort)!.by;
    const m = new Map<string, Group>();
    for (const d of decks) {
      if (show !== "all" && !!d.suspended !== (show === "suspended")) continue;
      if (section && (category(d.topic)?.section ?? d.section) !== section) continue;
      if (q && !`${d.name} ${d.description} ${d.topic} ${category(d.topic)?.name ?? ""} ${d.sources.map((s) => s.label).join(" ")}`.toLowerCase().includes(q)) continue;
      const { key, title } = groupOf(d, sort);
      const g = m.get(key) ?? { key, title, decks: [] };
      g.decks.push(d);
      m.set(key, g);
    }
    for (const g of m.values()) g.decks.sort((a, b) => a.suspended - b.suspended || by(a, b) || lower(a.name, b.name));
    return [...m.values()].sort((a, b) => lower(a.key, b.key));
  }, [decks, sort, search, section, show]);

  async function suspend(list: DeckSummary[], suspended: boolean) {
    setBusy(true);
    setError("");
    try {
      await setDecksSuspended(list.map((d) => d.id), suspended);
      router.refresh();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const asleep = decks.filter((d) => d.suspended).length;
  return (
    <div className="space-y-5">
      {decks.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search decks or files" aria-label="Search decks or files" className={`${inputCls} w-full sm:w-56`} />
          <label className="flex items-center gap-2 text-xs text-faint">
            Sort by
            <select
              value={sort}
              onChange={(e) => {
                try {
                  localStorage.setItem(SORT, e.target.value);
                } catch {}
                window.dispatchEvent(new Event(SORT_EVENT));
              }}
              className={inputCls}
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <select value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section" className={inputCls}>
            <option value="">All sections</option>
            {SECTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.short}
              </option>
            ))}
          </select>
          {asleep > 0 && (
            <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Active or suspended" className={inputCls}>
              <option value="all">Active and suspended</option>
              <option value="active">Active ({decks.length - asleep})</option>
              <option value="suspended">Suspended ({asleep})</option>
            </select>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
      {groups.map((g) => {
        const active = g.decks.filter((d) => !d.suspended);
        return (
          <section key={g.key} className="space-y-2">
            {g.title && (
              <div className="flex items-baseline gap-3">
                <h2 className={`${labelCls} min-w-0 [overflow-wrap:anywhere]`}>{g.title}</h2>
                {g.decks.length > 1 && (
                  <button onClick={() => suspend(active.length ? active : g.decks, active.length > 0)} disabled={busy} className="shrink-0 text-xs text-faint hover:text-prose">
                    {active.length ? `Suspend ${active.length === g.decks.length ? "all" : "the other"} ${active.length}` : `Resume all ${g.decks.length}`}
                  </button>
                )}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {g.decks.map((d) => (
                <DeckTile key={d.id} d={d} busy={busy} onSuspend={() => suspend([d], !d.suspended)} />
              ))}
            </div>
          </section>
        );
      })}
      {decks.length > 0 && !groups.length && <p className="py-6 text-center text-sm text-faint">No decks match.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <NewDeck />
      </div>
    </div>
  );
}

function DeckTile({ d, busy, onSuspend }: { d: DeckSummary; busy: boolean; onSuspend: () => void }) {
  const section = category(d.topic)?.section ?? d.section;
  return (
    <div className={`${panelCls} group relative flex flex-col transition-colors hover:border-accent/60 ${d.suspended ? "border-dashed" : ""}`}>
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(section) }} />
        <span className="text-[11px] uppercase tracking-widest text-faint">
          {sectionShort(section)}
          {d.topic && ` · ${d.topic}`}
        </span>
        {!!d.suspended && <span className="rounded bg-[#d95926]/15 px-1.5 py-0.5 text-[11px] text-[#e7a46b]">Suspended</span>}
        {/* Above the link that covers the tile. */}
        <button onClick={onSuspend} disabled={busy} aria-label={`${d.suspended ? "Resume" : "Suspend"} ${d.name}`} className="relative z-10 -my-2 -mr-2 ml-auto px-2 py-2 text-xs text-faint hover:text-prose">
          {d.suspended ? "Resume" : "Suspend"}
        </button>
      </div>
      <Link href={`/decks/${d.id}`} className={`mt-2 font-medium after:absolute after:inset-0 group-hover:text-accent [overflow-wrap:anywhere] ${d.suspended ? "text-subtle" : "text-prose"}`}>
        {d.name}
      </Link>
      {d.description && <p className="mt-0.5 line-clamp-2 text-xs text-faint">{d.description}</p>}
      <p className="mt-3 text-xs text-subtle tabular-nums">
        {d.suspended ? "Paused" : <><span className="text-prose">{d.due}</span> due · {d.fresh} new</>} · {d.total} cards
        {d.off > 0 && <span className="text-faint"> · {d.off} suspended</span>}
      </p>
      {d.sources.length > 0 && (
        <p className="mt-1 truncate text-xs text-faint" title={d.sources.map((s) => `${s.label} (${s.cards})`).join("\n")}>
          From {d.sources[0].label}
          {d.sources.length > 1 && ` +${d.sources.length - 1} more`}
        </p>
      )}
    </div>
  );
}
