import { route } from "../../../../lib/route";
import { sendToAll } from "../../../../lib/push";

/** Sends a test notification to every device. */
export const POST = route(async (request) => {
  const sent = await sendToAll({ title: "Notifications are on", body: "You'll get block reminders, a morning summary and a check-in nudge here.", url: "/today", tag: "test" }, request.nextUrl.origin, 600);
  return { sent };
});
