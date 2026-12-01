import type { Client } from "@libsql/client";

// The official AAMC prep materials, seeded once as a checklist. Product names
// change between years, so the list is editable on the Exams page.
// kind: full_length (scheduled by the planner), bank, other.

export const AAMC_KINDS = ["full_length", "bank", "other"] as const;
export type AamcKind = (typeof AAMC_KINDS)[number];

export type AamcMaterial = {
  id: number;
  name: string;
  kind: AamcKind;
  section: string;
  sort: number;
  done: number;
  done_date: string | null;
  exam_id: number | null;
  notes: string;
};

const SEED: { name: string; kind: AamcKind; section?: string }[] = [
  { name: "Sample Test (unscored)", kind: "full_length" },
  { name: "Free Practice Exam", kind: "full_length" },
  { name: "Practice Exam 1", kind: "full_length" },
  { name: "Practice Exam 2", kind: "full_length" },
  { name: "Practice Exam 3", kind: "full_length" },
  { name: "Practice Exam 4", kind: "full_length" },
  { name: "Practice Exam 5", kind: "full_length" },
  { name: "Practice Exam 6", kind: "full_length" },
  { name: "Section Bank Vol. 1", kind: "bank" },
  { name: "Section Bank Vol. 2", kind: "bank" },
  { name: "Biology Question Pack Vol. 1", kind: "bank", section: "bb" },
  { name: "Biology Question Pack Vol. 2", kind: "bank", section: "bb" },
  { name: "Chemistry Question Pack", kind: "bank", section: "cp" },
  { name: "Physics Question Pack", kind: "bank", section: "cp" },
  { name: "CARS Question Pack Vol. 1", kind: "bank", section: "cars" },
  { name: "CARS Question Pack Vol. 2", kind: "bank", section: "cars" },
  { name: "CARS Question Bank", kind: "bank", section: "cars" },
  { name: "Independent Question Bank", kind: "bank" },
  { name: "Official Guide questions", kind: "other" },
  { name: "AAMC Flashcards", kind: "other" },
];

export async function seedAamc(db: Client) {
  const done = await db.execute("SELECT 1 FROM settings WHERE key = '_aamc_seeded'");
  if (done.rows.length) return;
  const any = await db.execute("SELECT COUNT(*) AS n FROM aamc_materials");
  if (Number(any.rows[0].n) === 0) {
    await db.batch(
      SEED.map((m, i) => ({
        sql: "INSERT INTO aamc_materials (name, kind, section, sort) VALUES (?, ?, ?, ?)",
        args: [m.name, m.kind, m.section ?? "", i],
      })),
      "write"
    );
  }
  await db.execute("INSERT OR IGNORE INTO settings (key, value) VALUES ('_aamc_seeded', 'true')");
}
