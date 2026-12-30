"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FEATURES, featureLabel, type FeatureId } from "../../../lib/features";
import BackupPanel from "./BackupPanel";
import NotificationsPanel from "./NotificationsPanel";
import StartFresh from "./StartFresh";
import type { Settings } from "../../../lib/settings";
import { niceDate } from "../../../lib/time";
import { api, btnCls, errMsg, ghostCls, inputCls, labelCls, panelCls, quietBtnCls } from "../../ui";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default function SettingsClient({
  settings,
  feedUrl,
  notifyUrl,
  off,
  cleared,
  restored,
}: {
  settings: Settings;
  feedUrl: string;
  notifyUrl: string;
  off: string;
  cleared: boolean;
  restored: boolean;
}) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [offDay, setOffDay] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const weekly = s.hours.reduce((a, b) => a + b, 0);

  async function save(rebuild: boolean) {
    setBusy(true);
    setMsg("");
    try {
      await api("settings", "PATCH", {
        exam_date: s.exam_date,
        plan_start: s.plan_start,
        hours: s.hours,
        days_off: s.days_off,
        day_start_min: s.day_start_min,
        new_per_day: s.new_per_day,
        max_reviews: s.max_reviews,
        retention: s.retention,
        targets: s.targets,
        focus: s.focus,
        light_day: s.light_day,
        links: s.links.filter((l) => l.label.trim() && l.url.trim()),
      });
      if (rebuild) {
        const r = await api<{ tasks: number }>("plan", "POST");
        setMsg(`Saved, and planned ${r.tasks} tasks. See the Schedule.`);
      } else setMsg("Saved.");
      router.refresh();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const [featMsg, setFeatMsg] = useState("");
  async function toggle(id: FeatureId, on: boolean) {
    const features = { ...s.features, [id]: on };
    setS({ ...s, features });
    setFeatMsg("");
    try {
      await api("settings", "PATCH", { features });
      setFeatMsg(`${featureLabel(id)} ${on ? "on" : "off"}.`);
      router.refresh();
    } catch (err) {
      setS(s);
      setFeatMsg(errMsg(err));
    }
  }
  async function setAll(on: boolean, group: string) {
    const features = { ...s.features };
    for (const f of FEATURES) if (f.group === group) features[f.id] = on;
    setS({ ...s, features });
    try {
      await api("settings", "PATCH", { features });
      setFeatMsg(`All ${group.toLowerCase()} features ${on ? "on" : "off"}.`);
      router.refresh();
    } catch (err) {
      setS(s);
      setFeatMsg(errMsg(err));
    }
  }
  const numIn = (v: string) => (v === "" ? 0 : Number(v));
  const toMin = (h: number) => Math.round(h * 60);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-xl font-medium text-prose">Settings</h1>

      {restored && <p className="rounded border border-[#5fb877]/40 bg-[#5fb877]/10 px-3 py-2 text-sm text-subtle">Your backup is restored.</p>}
      {cleared && (
        <p className="rounded border border-[#5fb877]/40 bg-[#5fb877]/10 px-3 py-2 text-sm text-subtle">
          All clear. Set your exam date and hours below, then build your schedule from blocks on the Schedule page.
        </p>
      )}
      {off && !s.features[off as FeatureId] && (
        <p className="rounded border border-[#c98500]/40 bg-[#c98500]/10 px-3 py-2 text-sm text-subtle">
          <strong className="text-prose">{featureLabel(off)}</strong> is switched off. Turn it back on under Features below to open that page.
        </p>
      )}

      <section id="features" className={`${panelCls} scroll-mt-24 space-y-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-prose">Features</h2>
          <span className="text-xs text-faint">{featMsg || "Switch any part of the app on or off. Turning one off hides it; no data is deleted."}</span>
        </div>
        {(["Sprint", "Core"] as const).map((group) => (
          <div key={group}>
            <div className="mb-1.5 flex items-center gap-3">
              <span className={labelCls}>{group === "Sprint" ? "Sprint tools" : "Core features"}</span>
              <button onClick={() => setAll(true, group)} className={ghostCls}>
                all on
              </button>
              <button onClick={() => setAll(false, group)} className={ghostCls}>
                all off
              </button>
            </div>
            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {FEATURES.filter((f) => f.group === group).map((f) => (
                <li key={f.id} id={`feature-${f.id}`}>
                  <label className={`flex cursor-pointer items-start gap-3 rounded px-2 py-1.5 hover:bg-lift/50 ${off === f.id ? "bg-[#c98500]/10" : ""}`}>
                    <span className="relative mt-0.5 inline-flex shrink-0">
                      <input type="checkbox" checked={s.features[f.id]} onChange={(e) => toggle(f.id, e.target.checked)} className="peer sr-only" />
                      <span className="h-5 w-9 rounded-full bg-lift transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent" />
                      <span className="absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-faint transition-transform peer-checked:translate-x-4 peer-checked:bg-prose" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm text-prose">{f.label}</span>
                      <span className="block text-xs text-faint">{f.desc}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className={`${panelCls} space-y-4`}>
        <h2 className="text-sm font-medium text-prose">Exam and study plan</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            <span className={labelCls}>Exam date</span>
            <input type="date" value={s.exam_date ?? ""} onChange={(e) => setS({ ...s, exam_date: e.target.value || null })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Start planning on</span>
            <input type="date" value={s.plan_start ?? ""} onChange={(e) => setS({ ...s, plan_start: e.target.value || null })} className={`${inputCls} mt-1 w-full`} />
            <span className="text-[11px] text-faint">Blank = today</span>
          </label>
          <label>
            <span className={labelCls}>Study day starts at</span>
            <input
              type="time"
              step={900}
              value={toTime(s.day_start_min)}
              onChange={(e) => {
                const [h, m] = e.target.value.split(":").map(Number);
                if (Number.isFinite(h)) setS({ ...s, day_start_min: h * 60 + (m || 0) });
              }}
              className={`${inputCls} mt-1 w-full`}
            />
          </label>
        </div>
        <div>
          <span className={labelCls}>Hours available each day · {weekly}h/week</span>
          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {DAYS.map((d, i) => (
              <label key={d} className="text-center">
                <span className="text-[11px] text-faint">{d}</span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  step={0.5}
                  value={s.hours[i]}
                  onChange={(e) => setS({ ...s, hours: s.hours.map((h, j) => (j === i ? Number(e.target.value) : h)) })}
                  className={`${inputCls} mt-0.5 w-full text-center tabular-nums`}
                />
              </label>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-faint">Full-lengths go on your longest days. Most people plan 20–40 hours a week over 2–4 months.</p>
        </div>
        <div>
          <span className={labelCls}>Days off</span>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {s.days_off.map((d) => (
              <span key={d} className="flex items-center gap-1 rounded bg-lift px-2 py-0.5 text-xs text-subtle">
                {niceDate(d)}
                <button onClick={() => setS({ ...s, days_off: s.days_off.filter((x) => x !== d) })} className="text-faint hover:text-prose" aria-label={`Remove ${d}`}>
                  ×
                </button>
              </span>
            ))}
            <input type="date" value={offDay} onChange={(e) => setOffDay(e.target.value)} className={`${inputCls} py-1`} />
            <button
              disabled={!offDay}
              onClick={() => {
                setS({ ...s, days_off: [...new Set([...s.days_off, offDay])].sort() });
                setOffDay("");
              }}
              className={ghostCls}
            >
              + add
            </button>
          </div>
        </div>
      </section>

      <section className={`${panelCls} space-y-4`}>
        <h2 className="text-sm font-medium text-prose">Flashcards</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            <span className={labelCls}>New cards per day</span>
            <input type="number" min={0} max={500} value={s.new_per_day} onChange={(e) => setS({ ...s, new_per_day: Number(e.target.value) })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Max reviews per day</span>
            <input type="number" min={10} max={5000} value={s.max_reviews} onChange={(e) => setS({ ...s, max_reviews: Number(e.target.value) })} className={`${inputCls} mt-1 w-full`} />
          </label>
          <label>
            <span className={labelCls}>Target retention · {Math.round(s.retention * 100)}%</span>
            <input
              type="range"
              min={0.8}
              max={0.95}
              step={0.01}
              value={s.retention}
              onChange={(e) => setS({ ...s, retention: Number(e.target.value) })}
              className="mt-2 w-full accent-[#4a7c59]"
            />
          </label>
        </div>
        <p className="text-[11px] text-faint">Higher retention means more reviews per day. 90% is the usual choice.</p>
      </section>

      {(s.features.targets || s.features.focus || s.features.taper) && (
        <section id="targets" className={`${panelCls} scroll-mt-24 space-y-4`}>
          <h2 className="text-sm font-medium text-prose">Sprint</h2>
          {s.features.targets && (
            <div>
              <span className={labelCls}>Daily targets (0 = none)</span>
              <div className="mt-1 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label>
                  <span className="text-[11px] text-faint">Study hours</span>
                  <input
                    type="number"
                    min={0}
                    max={16}
                    step={0.5}
                    value={s.targets.minutes / 60}
                    onChange={(e) => setS({ ...s, targets: { ...s.targets, minutes: toMin(numIn(e.target.value)) } })}
                    className={`${inputCls} mt-0.5 w-full`}
                  />
                </label>
                <label>
                  <span className="text-[11px] text-faint">Cards reviewed</span>
                  <input type="number" min={0} value={s.targets.cards} onChange={(e) => setS({ ...s, targets: { ...s.targets, cards: numIn(e.target.value) } })} className={`${inputCls} mt-0.5 w-full`} />
                </label>
                <label>
                  <span className="text-[11px] text-faint">Questions</span>
                  <input type="number" min={0} value={s.targets.questions} onChange={(e) => setS({ ...s, targets: { ...s.targets, questions: numIn(e.target.value) } })} className={`${inputCls} mt-0.5 w-full`} />
                </label>
                <label>
                  <span className="text-[11px] text-faint">CARS passages</span>
                  <input type="number" min={0} value={s.targets.cars} onChange={(e) => setS({ ...s, targets: { ...s.targets, cars: numIn(e.target.value) } })} className={`${inputCls} mt-0.5 w-full`} />
                </label>
              </div>
            </div>
          )}
          {s.features.focus && (
            <div>
              <span className={labelCls}>Focus timer</span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {[
                  [25, 5],
                  [50, 10],
                  [90, 15],
                ].map(([w, r]) => (
                  <button
                    key={w}
                    onClick={() => setS({ ...s, focus: { work: w, rest: r } })}
                    className={`rounded border px-2.5 py-1 text-xs ${s.focus.work === w && s.focus.rest === r ? "border-accent bg-accent-dim text-prose" : "border-line text-faint hover:text-prose"}`}
                  >
                    {w}/{r}
                  </button>
                ))}
                <input type="number" min={5} max={180} value={s.focus.work} onChange={(e) => setS({ ...s, focus: { ...s.focus, work: numIn(e.target.value) } })} className={`${inputCls} w-20`} />
                <span className="text-xs text-faint">min focus,</span>
                <input type="number" min={1} max={60} value={s.focus.rest} onChange={(e) => setS({ ...s, focus: { ...s.focus, rest: numIn(e.target.value) } })} className={`${inputCls} w-20`} />
                <span className="text-xs text-faint">min break</span>
              </div>
              <p className="mt-1 text-[11px] text-faint">Runs inside the study timer. Your browser may ask to allow notifications the first time.</p>
            </div>
          )}
          {s.features.taper && (
            <label className="block">
              <span className={labelCls}>Weekly light day</span>
              <select value={s.light_day} onChange={(e) => setS({ ...s, light_day: Number(e.target.value) })} className={`${inputCls} mt-1 ml-0 block`}>
                <option value={-1}>None</option>
                {DAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-faint">Half the usual hours, no full-length. The final week also tapers (80% → 40%) and the last full-length lands a week out. Rebuild the plan to apply.</span>
            </label>
          )}
        </section>
      )}

      {s.features.resources && (
        <section id="resources" className={`${panelCls} scroll-mt-24 space-y-3`}>
          <h2 className="text-sm font-medium text-prose">Resources</h2>
          <ul className="space-y-1.5">
            {s.links.map((l, i) => (
              <li key={i} className="flex gap-2">
                <input
                  value={l.label}
                  onChange={(e) => setS({ ...s, links: s.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                  placeholder="Name"
                  className={`${inputCls} w-40 shrink-0`}
                />
                <input
                  value={l.url}
                  onChange={(e) => setS({ ...s, links: s.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })}
                  placeholder="https://…"
                  className={`${inputCls} min-w-0 flex-1`}
                />
                <button onClick={() => setS({ ...s, links: s.links.filter((_, j) => j !== i) })} className="px-1 text-faint hover:text-red-400" aria-label="Remove link">
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => setS({ ...s, links: [...s.links, { label: "", url: "https://" }] })} className={ghostCls}>
            + add link
          </button>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => save(true)} disabled={busy} className={btnCls}>
          Save &amp; rebuild plan
        </button>
        <button onClick={() => save(false)} disabled={busy} className={quietBtnCls}>
          Save only
        </button>
        {msg && <span className="text-xs text-faint">{msg}</span>}
      </div>

      {s.features.schedule && (
      <section className={`${panelCls} space-y-2`}>
        <h2 className="text-sm font-medium text-prose">Calendar subscription</h2>
        <p className="text-sm text-faint">
          Add your study plan to Google or Apple Calendar. It refreshes on its own as the plan changes. In Google Calendar: Other calendars → + → From URL. Keep the link private: anyone with it can see your plan.
        </p>
        <div className="flex gap-2">
          <input readOnly value={feedUrl} onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0 flex-1 font-mono text-xs`} />
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(feedUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className={quietBtnCls}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <a href={feedUrl.replace(/^https?:/, "webcal:")} className={ghostCls}>
          Open in Apple Calendar →
        </a>
      </section>
      )}

      <NotificationsPanel initial={settings.notify} notifyUrl={notifyUrl} checkinOn={s.features.checkin} />

      <p className="text-xs text-faint">Time zone: {s.time_zone} (follows this browser)</p>

      <section className={`${panelCls} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-sm font-medium text-prose">Storage &amp; limits</h2>
          <p className="text-sm text-faint">How much space your cards and images use, and how close you are to the free plans&apos; limits.</p>
        </div>
        <Link href="/settings/storage" className={quietBtnCls}>
          View storage
        </Link>
      </section>

      <BackupPanel />

      <StartFresh />
    </div>
  );
}
