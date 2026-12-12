"use client";

import { useEffect, useState } from "react";
import type { Notify } from "../../../lib/settings";
import { PUSH_HELP, usePush } from "../../components/usePush";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, panelCls, quietBtnCls } from "../../ui";

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (v: string, fallback: number) => {
  const [h, m] = v.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
};

type Device = { endpoint: string; device: string; created_at: string };

/** Settings → Notifications: this device on/off, what gets sent, and the pinger link. */
export default function NotificationsPanel({ initial, notifyUrl, checkinOn }: { initial: Notify; notifyUrl: string; checkinOn: boolean }) {
  const push = usePush();
  const [n, setN] = useState(initial);
  const [devices, setDevices] = useState<Device[]>([]);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);

  async function loadDevices() {
    try {
      setDevices((await api<{ devices: Device[] }>("push")).devices);
    } catch {
      // the list is a nicety
    }
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the device list once
    void loadDevices();
  }, [push.state]);

  async function save(next: Notify) {
    setN(next);
    setMsg("");
    try {
      await api("settings", "PATCH", { notify: next });
      setMsg("Saved");
      setTimeout(() => setMsg(""), 1500);
    } catch (err) {
      setMsg(errMsg(err));
    }
  }

  async function test() {
    setMsg("");
    try {
      const { sent } = await api<{ sent: number }>("push/test", "POST");
      setMsg(sent ? `Sent to ${sent} device${sent === 1 ? "" : "s"}` : "No devices are on yet");
    } catch (err) {
      setMsg(errMsg(err));
    }
  }

  async function remove(endpoint: string) {
    await api("push", "DELETE", { endpoint });
    await loadDevices();
  }

  const check = "h-4 w-4 accent-[var(--color-accent)]";

  return (
    <section id="notifications" className={`${panelCls} scroll-mt-24 space-y-4`}>
      <div>
        <h2 className="text-sm font-medium text-prose">Notifications</h2>
        <p className="mt-1 text-sm text-faint">Reminders on your phone, even when the app is closed.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className={labelCls}>This device</span>
        {push.state === "on" ? (
          <>
            <span className="text-sm text-[#5fb877]">● On</span>
            <button onClick={push.disable} disabled={push.busy} className={quietBtnCls}>
              Turn off
            </button>
          </>
        ) : push.state === "off" ? (
          <button onClick={push.enable} disabled={push.busy} className={btnCls}>
            {push.busy ? "Turning on…" : "Turn on notifications"}
          </button>
        ) : (
          push.state !== "loading" && <span className="text-sm text-faint">Not available here</span>
        )}
        {devices.length > 0 && (
          <button onClick={test} className={quietBtnCls}>
            Send a test
          </button>
        )}
        {msg && <span className="text-xs text-faint">{msg}</span>}
      </div>
      {PUSH_HELP[push.state] && <p className="text-xs text-faint">{PUSH_HELP[push.state]}</p>}
      {push.error && <p className="text-xs text-red-400">{push.error}</p>}

      {devices.length > 0 && (
        <ul className="space-y-1 text-sm">
          {devices.map((d) => (
            <li key={d.endpoint} className="flex items-center gap-2 text-subtle">
              <span>{d.device || "Device"}</span>
              <span className="text-xs text-faint">since {d.created_at.slice(0, 10)}</span>
              <button onClick={() => remove(d.endpoint)} className={`${ghostCls} ml-auto`}>
                remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2.5 border-t border-line pt-4">
        <span className={labelCls}>What to send</span>
        <label className="flex flex-wrap items-center gap-2 text-sm text-prose">
          <input type="checkbox" checked={n.blocks} onChange={(e) => save({ ...n, blocks: e.target.checked })} className={check} />
          Upcoming schedule blocks,
          <input
            type="number"
            min={0}
            max={120}
            value={n.lead_min}
            onChange={(e) => setN({ ...n, lead_min: Number(e.target.value) || 0 })}
            onBlur={() => save(n)}
            className={`${inputCls} w-16`}
          />
          <span className="text-faint">min before</span>
        </label>
        <label className="flex flex-wrap items-center gap-2 text-sm text-prose">
          <input type="checkbox" checked={n.morning} onChange={(e) => save({ ...n, morning: e.target.checked })} className={check} />
          Morning summary at
          <input type="time" value={toTime(n.morning_min)} onChange={(e) => save({ ...n, morning_min: fromTime(e.target.value, n.morning_min) })} className={inputCls} />
        </label>
        {checkinOn && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-prose">
            <input type="checkbox" checked={n.checkin} onChange={(e) => save({ ...n, checkin: e.target.checked })} className={check} />
            Evening wrap-up reminder at
            <input type="time" value={toTime(n.checkin_min)} onChange={(e) => save({ ...n, checkin_min: fromTime(e.target.value, n.checkin_min) })} className={inputCls} />
            <span className="text-faint">(skipped if already done)</span>
          </label>
        )}
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        <span className={labelCls}>One-time setup: the reminder pinger</span>
        <p className="text-xs leading-relaxed text-faint">
          Reminders go out when this link is opened, so a free service needs to open it every 5 minutes. At cron-job.org: sign up → Create cronjob → paste the
          link → Every 5 minutes → Create. Keep the link private.
        </p>
        <div className="flex gap-2">
          <input readOnly value={notifyUrl} onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0 flex-1 font-mono text-xs`} />
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(notifyUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className={quietBtnCls}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </section>
  );
}
