import type { NextRequest } from "next/server";
import { validNotifyToken } from "../../../lib/auth";
import { runNotifications } from "../../../lib/push";

// Opened every few minutes by an outside pinger (cron-job.org) with the token
// from Settings → Notifications; sends whatever reminders have come due.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!validNotifyToken(request.nextUrl.searchParams.get("token"))) return new Response("Not found", { status: 404 });
  try {
    const sent = await runNotifications(request.nextUrl.origin);
    return Response.json({ ok: true, sent });
  } catch (err) {
    console.error(err);
    return Response.json({ ok: false }, { status: 500 });
  }
}
