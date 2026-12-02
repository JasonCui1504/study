import { run } from "../../../lib/db";
import { checkinsBetween } from "../../../lib/checkin";
import { bad, body, DATE, int, route, str } from "../../../lib/route";

export const GET = route(async (request) => {
  const p = request.nextUrl.searchParams;
  const from = p.get("from") ?? "0000-01-01";
  const to = p.get("to") ?? "9999-12-31";
  return { checkins: await checkinsBetween(from, to) };
});

/** Saves (or replaces) the check-in for a day. */
export const PUT = route(async (request) => {
  const b = await body(request);
  const date = str(b.date);
  if (!DATE.test(date)) throw bad("A date is required");
  const sleepN = Number(b.sleep);
  const sleep = b.sleep === "" || b.sleep == null || !Number.isFinite(sleepN) ? null : Math.min(16, Math.max(0, Math.round(sleepN * 2) / 2));
  const scale = (v: unknown) => {
    const n = int(v);
    return n == null ? null : Math.min(5, Math.max(1, n));
  };
  await run(
    `INSERT INTO checkins (date, sleep, energy, stress, win, fix) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET sleep = excluded.sleep, energy = excluded.energy, stress = excluded.stress,
       win = excluded.win, fix = excluded.fix, updated_at = datetime('now')`,
    [date, sleep, scale(b.energy), scale(b.stress), str(b.win), str(b.fix)]
  );
  return { ok: true };
});
