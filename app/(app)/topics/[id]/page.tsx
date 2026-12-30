import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { all, one } from "../../../../lib/db";
import { gate } from "../../../../lib/gate";
import { MISTAKE_REASONS } from "../../../../lib/mistake-reasons";
import { OUTLINE, topic } from "../../../../lib/outline";
import { plain } from "../../../../lib/markup";
import { section, sectionColor } from "../../../../lib/sections";
import { hm, niceDate } from "../../../../lib/time";
import { labelCls, panelCls } from "../../../ui";
import TopicNotes from "./TopicNotes";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const t = topic((await params).id);
  return { title: t?.name ?? "Topic" };
}

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const settings = await gate("notes");
  const t = topic((await params).id);
  if (!t) notFound();
  const f = settings.features;
  const [rating, cards, mistakes, questions, sets, mins] = await Promise.all([
    one<{ confidence: number; content_done: number; notes: string }>("SELECT confidence, content_done, notes FROM topic_ratings WHERE topic_id = ?", [t.id]),
    all<{ id: number; front: string; lapses: number; deck: string }>(
      "SELECT c.id, c.front, c.lapses, d.name AS deck FROM cards c JOIN decks d ON d.id = c.deck_id WHERE c.topic_id = ? ORDER BY c.lapses DESC, c.id LIMIT 40",
      [t.id]
    ),
    all<{ id: number; date: string; reason: string; question: string; takeaway: string }>(
      "SELECT id, date, reason, question, takeaway FROM mistakes WHERE topic_id = ? ORDER BY date DESC, id DESC LIMIT 40",
      [t.id]
    ),
    all<{ id: number; stem: string; tries: number; right: number }>(
      `SELECT q.id, q.stem, COUNT(a.id) AS tries, COALESCE(SUM(a.correct), 0) AS right
       FROM questions q LEFT JOIN question_attempts a ON a.question_id = q.id WHERE q.topic_id = ? GROUP BY q.id ORDER BY q.id LIMIT 40`,
      [t.id]
    ),
    one<{ total: number; correct: number }>("SELECT SUM(total) AS total, SUM(correct) AS correct FROM practice_sets WHERE topic_id = ?", [t.id]),
    one<{ m: number }>("SELECT SUM(minutes) AS m FROM sessions WHERE topic_id = ? AND ended_at IS NOT NULL", [t.id]),
  ]);
  const cat = OUTLINE.find((c) => c.id === t.category)!;
  const answered = Number(sets?.total ?? 0) + questions.reduce((a, q) => a + Number(q.tries), 0);
  const right = Number(sets?.correct ?? 0) + questions.reduce((a, q) => a + Number(q.right), 0);
  const all3 = OUTLINE.flatMap((c) => c.topics.map((x) => x.id));
  const idx = all3.indexOf(t.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <p className={labelCls}>
            <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: sectionColor(t.section) }} />
            {section(t.section)?.short} · {cat.id} {cat.name}
          </p>
          <h1 className="mt-1 text-xl font-medium text-prose">{t.name}</h1>
          <p className="text-xs text-faint">
            {hm(Number(mins?.m ?? 0))} studied · {answered ? `${Math.round((right / answered) * 100)}% on ${answered} questions` : "no questions logged"} · {cards.length} cards ·{" "}
            {mistakes.length} mistakes
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          {idx > 0 && (
            <Link href={`/topics/${all3[idx - 1]}`} className="text-faint hover:text-prose">
              ← Prev
            </Link>
          )}
          <Link href="/topics" className="text-faint hover:text-prose">
            All topics
          </Link>
          {idx < all3.length - 1 && (
            <Link href={`/topics/${all3[idx + 1]}`} className="text-faint hover:text-prose">
              Next →
            </Link>
          )}
        </div>
      </div>

      <TopicNotes topicId={t.id} initialNotes={rating?.notes ?? ""} initialConfidence={Number(rating?.confidence ?? 0)} canCard={f.flashcards} />

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        {f.flashcards && (
          <section className={panelCls}>
            <div className="mb-2 flex items-center">
              <h2 className="text-base font-medium text-prose">Cards · {cards.length}</h2>
              {cards.length > 0 && (
                <Link href={`/review?topic=${t.id}&mode=cram`} className="ml-auto text-xs text-faint hover:text-prose">
                  Cram these →
                </Link>
              )}
            </div>
            {cards.length ? (
              <ul className="divide-y divide-line text-sm">
                {cards.map((c) => (
                  <li key={c.id} className="flex gap-2 py-1.5">
                    <span className="min-w-0 flex-1 truncate text-subtle">{plain(c.front)}</span>
                    <span className="shrink-0 text-[11px] text-faint">{c.lapses ? `${c.lapses} lapses · ` : ""}{c.deck}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-faint">No cards tagged with this topic.</p>
            )}
          </section>
        )}
        {f.mistakes && (
          <section className={panelCls}>
            <div className="mb-2 flex items-center">
              <h2 className="text-base font-medium text-prose">Mistakes · {mistakes.length}</h2>
              <Link href={`/mistakes?topic=${t.id}`} className="ml-auto text-xs text-faint hover:text-prose">
                In the log →
              </Link>
            </div>
            {mistakes.length ? (
              <ul className="divide-y divide-line text-sm">
                {mistakes.map((m) => (
                  <li key={m.id} className="py-1.5">
                    <p className="text-subtle">{m.takeaway || m.question}</p>
                    <p className="text-[11px] text-faint">
                      {niceDate(m.date)} · {MISTAKE_REASONS.find((r) => r.id === m.reason)?.label ?? m.reason}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-faint">No mistakes logged on this topic.</p>
            )}
          </section>
        )}
        {f.qbank && questions.length > 0 && (
          <section className={panelCls}>
            <div className="mb-2 flex items-center">
              <h2 className="text-base font-medium text-prose">Bank questions · {questions.length}</h2>
              <Link href={`/practice/run?topic=${t.id}`} className="ml-auto text-xs text-faint hover:text-prose">
                Practise →
              </Link>
            </div>
            <ul className="divide-y divide-line text-sm">
              {questions.map((q) => (
                <li key={q.id} className="flex gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-subtle">{plain(q.stem)}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-faint">{Number(q.tries) ? `${q.right}/${q.tries}` : "new"}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
