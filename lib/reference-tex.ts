import katex from "katex";
import { SHEETS } from "./reference";

// The reference formulas typeset with KaTeX (the LaTeX engine for the web), on
// the server, so the page and the printable PDF show real math. Keyed
// "sheet:term". A formula that fails to parse falls back to its plain text.

let cache: Record<string, string> | null = null;

export function renderedTex(): Record<string, string> {
  if (cache) return cache;
  const out: Record<string, string> = {};
  for (const s of SHEETS) {
    for (const e of s.entries) {
      if (!e.tex) continue;
      try {
        // Each equation (split at \qquad) stays whole; lines only break between equations.
        out[`${s.id}:${e.term}`] = e.tex
          .split(/\\qquad/)
          .map((part) => `<span class="ref-eq">${katex.renderToString(part.trim(), { throwOnError: true, displayMode: false, strict: "ignore" })}</span>`)
          .join("");
      } catch {
        // Leave it out; the entry shows its plain-text formula instead.
      }
    }
  }
  cache = out;
  return out;
}
