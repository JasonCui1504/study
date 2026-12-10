import type { Metadata } from "next";
import Link from "next/link";
import "katex/dist/katex.min.css";
import { gate } from "../../../lib/gate";
import { SHEETS } from "../../../lib/reference";
import { renderedTex } from "../../../lib/reference-tex";
import { sectionColor } from "../../../lib/sections";
import { requireUser } from "../../../lib/session-user";
import PrintButton from "./PrintButton";

export const metadata: Metadata = { title: "Reference sheets (PDF)" };
export const dynamic = "force-dynamic";

// A paper version of the reference sheets: white page, two columns, formulas
// typeset with KaTeX. "Save as PDF" opens the browser's print dialog, where
// "Save as PDF" is the destination.

export default async function PrintReference({ searchParams }: { searchParams: Promise<{ sheet?: string; notes?: string }> }) {
  await requireUser();
  await gate("reference");
  const { sheet, notes } = await searchParams;
  const picked = (sheet ?? "").split(",").filter((id) => SHEETS.some((s) => s.id === id));
  const sheets = picked.length ? SHEETS.filter((s) => picked.includes(s.id)) : SHEETS;
  const withNotes = notes !== "0";
  const tex = renderedTex();
  const href = (ids: string[], n = withNotes) => {
    const p = new URLSearchParams();
    if (ids.length) p.set("sheet", ids.join(","));
    if (!n) p.set("notes", "0");
    const qs = p.toString();
    return `/print/reference${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="ref-print min-h-screen flex-1 bg-[#e9ecea] text-[#111] print:bg-white">
      <style>{`
        @page { size: letter; margin: 0.45in; }
        @media print {
          /* The app's dark color-scheme would paint the PDF's page margins dark. */
          html { color-scheme: light; }
          html, body { background: #fff !important; }
          .ref-print .katex { font-size: 1.02em; }
        }
        .ref-print .katex { font-size: 1.08em; }
      `}</style>

      <div className="sticky top-0 z-10 border-b border-[#cfd5d2] bg-white/95 px-4 py-3 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[8.5in] flex-wrap items-center gap-2 text-sm">
          <Link href="/reference" className="text-[#555] hover:text-black">
            ← Back
          </Link>
          <span className="mx-1 text-[#bbb]">|</span>
          <Link href={href([])} className={`rounded px-2 py-0.5 ${picked.length ? "text-[#555] hover:text-black" : "bg-[#111] text-white"}`}>
            All
          </Link>
          {SHEETS.map((s) => {
            const on = picked.includes(s.id);
            const next = on ? picked.filter((id) => id !== s.id) : [...picked, s.id];
            return (
              <Link key={s.id} href={href(next)} className={`rounded px-2 py-0.5 ${on ? "bg-[#111] text-white" : "text-[#555] hover:text-black"}`}>
                {s.title.replace(/ equations$/, "")}
              </Link>
            );
          })}
          <Link href={href(picked, !withNotes)} className="ml-2 text-[#555] hover:text-black">
            {withNotes ? "Hide notes" : "Show notes"}
          </Link>
          <PrintButton />
        </div>
        <p className="mx-auto mt-1 max-w-[8.5in] text-xs text-[#777]">
          Click sheets to pick several. In the print dialog choose <b>Save as PDF</b> as the destination (turn off headers and footers for a clean page).
        </p>
      </div>

      <article className="mx-auto my-6 max-w-[8.5in] bg-white px-[0.5in] py-[0.45in] shadow-sm print:m-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="mb-4 flex items-baseline gap-4 border-b-2 border-[#111] pb-1.5">
          <h1 className="shrink-0 text-lg font-semibold tracking-tight">MCAT reference sheets</h1>
          <span className="ml-auto text-right text-xs text-[#666]">{sheets.map((s) => s.title).join(" · ")}</span>
        </header>
        <div className="columns-1 gap-8 sm:columns-2 print:columns-2">
          {sheets.map((s) => (
            <section key={s.id} className="mb-4">
              <h2 className="mb-1.5 flex items-center gap-1.5 border-b border-[#ccc] pb-0.5 text-[13px] font-semibold uppercase tracking-wide break-after-avoid">
                <span className="h-2 w-2 rounded-full print:[print-color-adjust:exact]" style={{ background: sectionColor(s.section) }} />
                {s.title}
              </h2>
              <dl>
                {s.entries.map((e) => {
                  const html = tex[`${s.id}:${e.term}`];
                  return (
                    <div key={e.term} className="break-inside-avoid py-1 text-[12px] leading-snug">
                      <dt className="font-semibold">{e.term}</dt>
                      <dd>
                        {html ? <div className="overflow-x-auto py-0.5 print:overflow-visible" dangerouslySetInnerHTML={{ __html: html }} /> : <div>{e.detail}</div>}
                        {withNotes && e.note && <div className="text-[11px] text-[#555]">{e.note}</div>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
