import type { Metadata } from "next";
import { all } from "../../../lib/db";
import { BUILTIN_BLOCKS, type BlockTemplate } from "../../../lib/blocks";
import { topic } from "../../../lib/outline";
import { today, type Task } from "../../../lib/queries";
import ScheduleClient from "./ScheduleClient";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Schedule" };
export const dynamic = "force-dynamic";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const settings = await gate("schedule");
  // ?topic=1A.2 (from "Schedule it" on Weak areas) opens a new block for that topic.
  const forTopic = topic((await searchParams).topic);
  const [tasks, custom] = await Promise.all([
    all<Task>("SELECT * FROM tasks ORDER BY date, COALESCE(start_min, 9999), id"),
    all<{ id: number; name: string; kind: string; section: string; duration_min: number; notes: string; builtin: string | null }>("SELECT * FROM block_templates ORDER BY name"),
  ]);
  const row = (c: (typeof custom)[number]) => ({
    custom: Number(c.id),
    name: c.name,
    kind: c.kind,
    section: c.section,
    duration_min: Number(c.duration_min),
    notes: c.notes,
  });
  // Built-in blocks, with your edits laid over them, then the ones you made.
  const blocks: BlockTemplate[] = [
    ...BUILTIN_BLOCKS.map((b) => {
      const o = custom.find((c) => c.builtin === b.key);
      return o ? { ...b, ...row(o), edited: true } : b;
    }),
    ...custom.filter((c) => !c.builtin).map((c) => ({ ...row(c), key: `c:${c.id}`, group: "Your blocks" })),
  ];
  return (
    <ScheduleClient
      tasks={tasks}
      today={today(settings)}
      examDate={settings.exam_date}
      dayStart={settings.day_start_min}
      blocks={blocks}
      zone={settings.time_zone}
      blocksZone={settings.schedule_zone}
      weeklyHours={settings.hours.reduce((a, h) => a + h, 0)}
      daysOff={settings.days_off}
      forTopic={forTopic ? { id: forTopic.id, section: forTopic.section } : null}
    />
  );
}
