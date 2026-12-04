import { bad, body, route, str } from "../../../lib/route";
import { devices, publicKey, removeSubscription, saveSubscription } from "../../../lib/push";

/** The key a device needs to subscribe, and the devices already on. */
export const GET = route(async () => ({ publicKey: await publicKey(), devices: await devices() }));

/** Turns notifications on for this device. */
export const POST = route(async (request) => {
  const b = await body(request);
  const sub = (b.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const endpoint = str(sub.endpoint);
  const p256dh = str(sub.keys?.p256dh);
  const auth = str(sub.keys?.auth);
  if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) throw bad("Not a push subscription");
  await saveSubscription({ endpoint, p256dh, auth }, str(b.device));
  return { ok: true };
});

/** Turns notifications off for a device. */
export const DELETE = route(async (request) => {
  const endpoint = str((await body(request)).endpoint);
  if (!endpoint) throw bad("Which device?");
  await removeSubscription(endpoint);
  return { ok: true };
});
