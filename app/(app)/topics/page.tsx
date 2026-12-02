import type { Metadata } from "next";
import Link from "next/link";
import { all } from "../../../lib/db";
import { gate } from "../../../lib/gate";
import { OUTLINE, topic } from "../../../lib/outline";
import { sectionColor, SECTIONS } from "../../../lib/sections";
import { panelCls } from "../../ui";

export const metadata: Metadata = { title: "Topic notes" };
export const dynamic = "force-dynamic";

export default async function TopicsPage() {
  await gate("notes");
  const notes = await all<{ topic_id: string; notes: string; updated_at: string }>(
    "SELECT topic_id, notes, updated_at FROM topic_ratings WHERE TRIM(notes) != '' ORDER BY updated_at DESC"
  );
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-prose">Topic notes</h1>
        <p className="text-sm text-faint">Your own notes on each AAMC outline topic, with its cards, mistakes and questions on one page.</p>
      </div>
      <section className={panelCls}>
        <h2 className="mb-2 text-base font-medium text-prose">Your notes · {notes.length}</h2>
        {notes.length ? (
          <ul className="divide-y divide-line">
            {notes.map((n) => {
              const t = topic(n.topic_id);
              return (
                <li key={n.topic_id} className="py-2">
                  <Link href={`/topics/${n.topic_id}`} className="group block">
                    <span className="flex items-center gap-2 text-sm text-prose group-hover:text-accent">
                      <span className="h-2 w-2 rounded-full" style={{ background: sectionColor(t?.section) }} />
                      {t?.name ?? n.topic_id}
                    </span>
                    <span className="line-clamp-2 block whitespace-pre-wrap pl-4 text-xs text-faint">{n.notes}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-faint">No notes yet. Pick a topic below (or click any topic in the Outline) to start.</p>
        )}
      </section>
      {SECTIONS.filter((s) => s.id !== "cars").map((s) => (
        <section key={s.id} className={panelCls}>
          <h2 className="mb-2 flex items-center gap-2 text-base font-medium text-prose">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.short} — {s.name}
          </h2>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {OUTLINE.filter((c) => c.section === s.id).map((c) => (
              <div key={c.id}>
                <p className="text-[11px] uppercase tracking-widest text-faint">
                  {c.id} · {c.name}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {c.topics.map((t) => (
                    <li key={t.id}>
                      <Link href={`/topics/${t.id}`} className="text-sm text-subtle hover:text-prose">
                        {t.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
