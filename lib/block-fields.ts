import { BUILTIN_BLOCKS } from "./blocks";
import { TASK_KINDS } from "./planner";
import { bad, int, str } from "./route";
import { SECTION_IDS } from "./sections";

export function blockFields(b: Record<string, unknown>) {
  const name = str(b.name);
  if (!name) throw bad("A name is required");
  return {
    name: name.slice(0, 80),
    kind: (TASK_KINDS as readonly string[]).includes(str(b.kind)) ? str(b.kind) : "custom",
    section: SECTION_IDS.includes(str(b.section)) ? str(b.section) : "",
    duration_min: Math.min(720, Math.max(5, int(b.duration_min, 60)!)),
    notes: str(b.notes),
    /** Set when this row edits a built-in block. */
    builtin: BUILTIN_BLOCKS.some((x) => x.key === str(b.builtin)) ? str(b.builtin) : null,
  };
}
