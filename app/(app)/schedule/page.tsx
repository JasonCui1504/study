import type { Metadata } from "next";
import { all } from "../../../lib/db";
import type { BlockTemplate } from "../../../lib/blocks";
import { today, type Task } from "../../../lib/queries";
import ScheduleClient from "./ScheduleClient";
import { gate } from "../../../lib/gate";

export const metadata: Metadata = { title: "Schedule" };
export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const settings = await gate("schedule");
  const [tasks, custom] = await Promise.all([
    all<Task>("SELECT * FROM tasks ORDER BY date, COALESCE(start_min, 9999), id"),
    all<{ id: number; name: string; kind: string; section: string; duration_min: number; notes: string }>("SELECT * FROM block_templates ORDER BY name"),
  ]);
  const customBlocks: BlockTemplate[] = custom.map((c) => ({
    key: `c:${c.id}`,
    custom: Number(c.id),
    group: "Your blocks",
    name: c.name,
    kind: c.kind,
    section: c.section,
    duration_min: Number(c.duration_min),
    notes: c.notes,
  }));
  return (
    <ScheduleClient
      tasks={tasks}
      today={today(settings)}
      examDate={settings.exam_date}
      dayStart={settings.day_start_min}
      customBlocks={customBlocks}
      weeklyHours={settings.hours.reduce((a, h) => a + h, 0)}
      daysOff={settings.days_off}
    />
  );
}
