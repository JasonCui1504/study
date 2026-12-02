import Link from "next/link";
import { panelCls } from "../ui";

/** The resources hub: your bookmarked sites, opening in a new tab. */
export default function ResourcesPanel({ links }: { links: { label: string; url: string }[] }) {
  return (
    <section className={panelCls}>
      <div className="flex items-center">
        <h2 className="text-base font-medium text-prose">Resources</h2>
        <Link href="/settings#resources" className="ml-auto text-xs text-faint hover:text-prose">
          Edit →
        </Link>
      </div>
      {links.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {links.map((l) => (
            <a
              key={l.url + l.label}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded border border-line px-3 py-1.5 text-sm text-subtle transition-colors hover:border-accent hover:text-prose"
            >
              {l.label} <span className="text-faint">↗</span>
            </a>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm text-faint">No links yet. Add them in Settings.</p>
      )}
    </section>
  );
}
