import type { Metadata } from "next";
import Link from "next/link";
import { MEDIA_MAX } from "../../../../lib/media";
import { formatBytes } from "../../../../lib/bytes";
import { storageReport, TURSO_FREE, VERCEL_HOBBY } from "../../../../lib/storage";
import { labelCls, panelCls } from "../../../ui";
import BrowserStorage from "./BrowserStorage";

export const metadata: Metadata = { title: "Storage & limits" };
export const dynamic = "force-dynamic";

const count = (n: number) => n.toLocaleString("en-US");
const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const percent = (f: number) => (f > 0 && f < 0.01 ? "under 1%" : `${Math.floor(f * 100)}%`);

function level(f: number) {
  if (f >= 0.9) return { bar: "bg-red-400", text: "text-red-400", label: "⚠ Almost full" };
  if (f >= 0.7) return { bar: "bg-[#c98500]", text: "text-[#e0a030]", label: "⚠ Getting full" };
  return { bar: "bg-accent", text: "text-faint", label: "✓ Plenty left" };
}

function Meter({ label, used, limit, format }: { label: string; used: number; limit: number; format: (n: number) => string }) {
  const f = used / limit;
  const l = level(f);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="text-prose">{label}</span>
        <span className="tabular-nums text-subtle">
          {format(used)} of {format(limit)} ({percent(f)})
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-lift" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(f * 100))}>
        <div className={`h-full rounded-full ${l.bar}`} style={{ width: `${Math.min(100, f * 100)}%`, minWidth: used > 0 ? 4 : 0 }} />
      </div>
      <p className={`mt-1 text-xs ${l.text}`}>{l.label}</p>
    </div>
  );
}

export default async function StoragePage() {
  const r = await storageReport();
  const { usage, state } = r.account;
  const used = usage?.storage ?? r.total;
  const left = Math.max(0, TURSO_FREE.storage - used);
  const biggest = Math.max(1, ...r.groups.map((g) => g.bytes));
  const groups = [...r.groups].sort((a, b) => b.bytes - a.bytes);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <Link href="/settings" className="text-xs text-faint hover:text-prose">
          ← Settings
        </Link>
        <h1 className="mt-1 text-xl font-medium text-prose">Storage &amp; limits</h1>
      </div>

      <section className={`${panelCls} space-y-4`}>
        <h2 className="text-sm font-medium text-prose">Database (Turso free plan)</h2>
        <Meter label={usage ? "Storage, whole Turso account" : "Storage, this site"} used={used} limit={TURSO_FREE.storage} format={formatBytes} />
        {usage && (
          <>
            <Meter label="Rows read this month" used={usage.reads} limit={TURSO_FREE.reads} format={short} />
            <Meter label="Rows written this month" used={usage.writes} limit={TURSO_FREE.writes} format={short} />
          </>
        )}
        <div className="space-y-1 text-xs text-faint">
          {r.images.count > 0 && <p>Room for about {short(left / r.images.avg)} more pictures at your average size.</p>}
          {!usage && !r.exact && <p>The size is estimated from what&apos;s stored, so the real figure is a bit higher.</p>}
          {!usage && <p>The limit is shared by every database on your Turso account; other sites&apos; databases aren&apos;t counted here.</p>}
          {state === "error" && <p className="text-[#e0a030]">⚠ Couldn&apos;t get your account&apos;s usage from Turso. Check TURSO_API_TOKEN and TURSO_ORG.</p>}
          {state === "off" && (
            <p>
              Turso also allows {short(TURSO_FREE.reads)} rows read and {short(TURSO_FREE.writes)} written a month. To see those here, add TURSO_API_TOKEN and TURSO_ORG in Vercel (steps in the README), or
              check the{" "}
              <a href="https://app.turso.tech" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                Turso dashboard
              </a>
              .
            </p>
          )}
        </div>
      </section>

      <section className={`${panelCls} space-y-3`}>
        <h2 className="text-sm font-medium text-prose">What&apos;s using this site&apos;s space</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className={`${labelCls} text-left`}>
              <th className="pb-1 font-normal">Type</th>
              <th className="pb-1 text-right font-normal">Items</th>
              <th className="pb-1 text-right font-normal">Size</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.id}>
                <td className="w-full py-1.5 pr-4">
                  <span className="text-prose">{g.label}</span>
                  <div className="mt-1 h-1.5 rounded-r bg-accent" style={{ width: `${(g.bytes / biggest) * 100}%`, minWidth: g.bytes ? 2 : 0 }} />
                </td>
                <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-faint">{count(g.rows)}</td>
                <td className="whitespace-nowrap py-1.5 pl-3 text-right tabular-nums text-subtle">{formatBytes(g.bytes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {r.images.count > 0 && (
          <p className="text-xs text-faint">
            Images average {formatBytes(r.images.avg)}; the largest is {formatBytes(r.images.max)}. Each can be up to {formatBytes(MEDIA_MAX)}.
          </p>
        )}
        <p className="text-xs text-faint">Deleting a deck frees its cards and images. The database reuses that space, though its total size may not drop.</p>
      </section>

      <section className={`${panelCls} space-y-2`}>
        <h2 className="text-sm font-medium text-prose">Hosting (Vercel Hobby plan)</h2>
        <ul className="space-y-1 text-sm">
          {VERCEL_HOBBY.map((l) => (
            <li key={l.label} className="flex justify-between gap-3">
              <span className="text-prose">{l.label}</span>
              <span className="text-right text-subtle">{l.limit}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-faint">
          These are the limits only; the site can&apos;t see how much you&apos;ve used. Look under Usage in the{" "}
          <a href="https://vercel.com/dashboard" target="_blank" rel="noreferrer" className="text-accent hover:underline">
            Vercel dashboard
          </a>
          . Going over can pause the site.
        </p>
      </section>

      <BrowserStorage />
      <p className="text-xs text-faint">Plan limits as of December 2026. They&apos;re different on a paid plan.</p>
    </div>
  );
}
