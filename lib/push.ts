import webpush, { WebPushError } from "web-push";
import { all, one, run } from "./db";
import { isStudy, KIND_LABELS, type TaskKind } from "./planner";
import { cardCounts, tasksBetween, today } from "./queries";
import { dueMistakeCount } from "./requiz";
import { sectionShort } from "./sections";
import { getSettings } from "./settings";
import { clock, hm } from "./time";

// Push notifications to phones and browsers (Web Push). Each device that turns
// notifications on stores a subscription here; the service worker in
// public/sw.js shows what arrives. Nothing runs on a timer inside the app:
// an outside pinger opens /api/notify every few minutes and `runNotifications`
// sends whatever has come due since the last run, each reminder only once.

export type PushPayload = { title: string; body: string; url?: string; tag?: string };
type Sub = { endpoint: string; p256dh: string; auth: string };

/** The server's signing keys, made the first time they're needed. */
async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const row = await one<{ public_key: string; private_key: string }>("SELECT public_key, private_key FROM push_keys WHERE id = 1");
  if (row) return { publicKey: row.public_key, privateKey: row.private_key };
  const keys = webpush.generateVAPIDKeys();
  await run("INSERT OR IGNORE INTO push_keys (id, public_key, private_key) VALUES (1, ?, ?)", [keys.publicKey, keys.privateKey]);
  // Another request may have won the race; read back whichever was saved.
  return vapidKeys();
}

export async function publicKey(): Promise<string> {
  return (await vapidKeys()).publicKey;
}

export async function saveSubscription(sub: Sub, device: string) {
  await run(
    `INSERT INTO push_subs (endpoint, p256dh, auth, device) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device`,
    [sub.endpoint, sub.p256dh, sub.auth, device.slice(0, 80)]
  );
}

export async function removeSubscription(endpoint: string) {
  await run("DELETE FROM push_subs WHERE endpoint = ?", [endpoint]);
}

export function devices() {
  return all<{ endpoint: string; device: string; created_at: string }>("SELECT endpoint, device, created_at FROM push_subs ORDER BY created_at");
}

/**
 * Sends to every device; drops devices the push service says are gone.
 * `origin` (https://…) identifies the sender to Apple/Google.
 */
export async function sendToAll(payload: PushPayload, origin: string, ttlSeconds = 3600): Promise<number> {
  const { publicKey: pub, privateKey } = await vapidKeys();
  const subject = origin.startsWith("https://") ? origin : "mailto:study@example.com";
  const subs = await all<Sub>("SELECT endpoint, p256dh, auth FROM push_subs");
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          TTL: ttlSeconds,
          urgency: "high",
          vapidDetails: { subject, publicKey: pub, privateKey },
        });
        sent++;
      } catch (err) {
        if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) await removeSubscription(s.endpoint);
        else console.error("Push failed", err);
      }
    })
  );
  return sent;
}

/** Minutes after midnight in a time zone. */
function localMinutes(now: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

/** Records `key` as sent; false if it already was. */
async function claim(key: string): Promise<boolean> {
  const rs = await run("INSERT OR IGNORE INTO push_sent (key) VALUES (?)", [key]);
  return rs.rowsAffected > 0;
}

// How late a reminder may still go out if the pinger skipped a run.
const BLOCK_GRACE_MIN = 5;
const DAILY_WINDOW_MIN = 120;

/** Sends whatever reminders are due right now. Safe to call as often as you like. */
export async function runNotifications(origin: string, now = new Date()): Promise<string[]> {
  const settings = await getSettings();
  const n = settings.notify;
  const t = today(settings, now);
  const nowMin = localMinutes(now, settings.time_zone);
  const subs = await one<{ n: number }>("SELECT COUNT(*) AS n FROM push_subs");
  if (!Number(subs?.n)) return [];
  const sent: string[] = [];
  const tasks = settings.features.schedule ? await tasksBetween(t, t) : [];

  // Upcoming blocks. The key includes the start time, so moving a block re-arms it.
  if (n.blocks) {
    for (const task of tasks) {
      if (task.done || task.start_min == null || !isStudy(task.kind)) continue;
      if (nowMin < task.start_min - n.lead_min || nowMin > task.start_min + BLOCK_GRACE_MIN) continue;
      if (!(await claim(`block:${task.id}:${t}:${task.start_min}`))) continue;
      const until = task.start_min - nowMin;
      const when = until > 0 ? `in ${until} min` : "now";
      const label = [KIND_LABELS[task.kind as TaskKind], task.section && sectionShort(task.section)].filter(Boolean).join(" · ");
      await sendToAll(
        {
          title: `${task.title} · starts ${when}`,
          body: `${clock(task.start_min)}–${clock(task.start_min + task.duration_min)}${label ? ` · ${label}` : ""}`,
          url: "/today",
          tag: `block-${task.id}`,
        },
        origin,
        15 * 60
      );
      sent.push(`block ${task.id}`);
    }
  }

  // Morning summary.
  if (n.morning && nowMin >= n.morning_min && nowMin < n.morning_min + DAILY_WINDOW_MIN && (await claim(`morning:${t}`))) {
    const study = tasks.filter((x) => isStudy(x.kind));
    const planned = study.reduce((a, x) => a + x.duration_min, 0);
    const bits: string[] = [];
    if (planned) bits.push(`${hm(planned)} planned`);
    if (settings.features.flashcards) {
      const c = await cardCounts(settings);
      if (c.due + c.newAvailable) bits.push(`${c.due + c.newAvailable} cards`);
    }
    if (settings.features.requiz && settings.features.mistakes) {
      const m = await dueMistakeCount(t);
      if (m) bits.push(`${m} mistake${m === 1 ? "" : "s"} to re-quiz`);
    }
    const first = study.find((x) => x.start_min != null && !x.done);
    await sendToAll(
      {
        title: study.length ? "Today's plan" : "Good morning",
        body: [bits.join(" · ") || "Nothing planned today. A rest day!", first ? `First up: ${first.title} at ${clock(first.start_min!)}` : ""]
          .filter(Boolean)
          .join("\n"),
        url: "/today",
        tag: "morning",
      },
      origin,
      3 * 3600
    );
    sent.push("morning");
  }

  // Evening check-in, only if it isn't done yet.
  if (settings.features.checkin && n.checkin && nowMin >= n.checkin_min && nowMin < n.checkin_min + DAILY_WINDOW_MIN) {
    const done = await one("SELECT 1 AS x FROM checkins WHERE date = ?", [t]);
    if (!done && (await claim(`checkin:${t}`))) {
      await sendToAll({ title: "Wrap up the day", body: "Tick off what's done, move what's left to tomorrow, and check in.", url: settings.features.today ? "/today/wrap" : "/", tag: "checkin" }, origin, 3 * 3600);
      sent.push("checkin");
    }
  }

  await run("DELETE FROM push_sent WHERE sent_at < datetime('now', '-3 days')");
  return sent;
}
