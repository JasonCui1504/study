// Readable text from a web page, for the question importer: block tags become
// line breaks, images become ![](url) markup, everything else is dropped.

const NAMED: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", deg: "°", plusmn: "±", times: "×", divide: "÷", micro: "µ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", omega: "ω", Omega: "Ω", rarr: "→", larr: "←", harr: "↔", le: "≤", ge: "≥", ne: "≠", asymp: "≈", sup2: "²", sup3: "³", middot: "·", bull: "•" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return NAMED[e] ?? m;
  });
}

/**
 * Gives list items the numbers or letters the browser would show, so questions
 * in an <ol> come out as "1. …" and choices in a lettered or nested list as "A. …".
 */
function numberLists(html: string): string {
  const stack: { ordered: boolean; letters: boolean; n: number }[] = [];
  return html.replace(/<(\/?)(ol|ul|li)\b([^>]*)>/gi, (tag, close: string, name: string, attrs: string) => {
    const n = name.toLowerCase();
    if (n === "li") {
      if (close) return "";
      const list = stack[stack.length - 1];
      if (!list?.ordered) return "\n";
      list.n++;
      return `\n${list.letters ? String.fromCharCode(64 + Math.min(list.n, 26)) : list.n}. `;
    }
    if (close) {
      stack.pop();
      return "\n";
    }
    const start = Number(attrs.match(/\bstart\s*=\s*["']?(\d+)/i)?.[1] ?? 1);
    const letters = /\btype\s*=\s*["']?[aA]\b|alpha/i.test(attrs) || (n === "ol" && stack.some((l) => l.ordered));
    stack.push({ ordered: n === "ol", letters, n: start - 1 });
    return "\n";
  });
}

export function htmlToText(html: string, baseUrl: string): { title: string; text: string } {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  // Prefer the main content when the page marks it.
  const main = html.match(/<(main|article)\b[\s\S]*?<\/\1>/i)?.[0] ?? html;
  const abs = (u: string) => {
    try {
      return new URL(decodeEntities(u), baseUrl).href;
    } catch {
      return "";
    }
  };
  const text = numberLists(
    main.replace(/<(script|style|noscript|svg|head|nav|footer|header|form|iframe|template)\b[\s\S]*?<\/\1>/gi, "").replace(/<!--[\s\S]*?-->/g, "")
  )
    .replace(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi, (_, src: string) => {
      const u = abs(src);
      return /^https?:/.test(u) ? `\n![](${u})\n` : "";
    })
    .replace(/<sup>([\s\S]*?)<\/sup>/gi, "^{$1}")
    .replace(/<sub>([\s\S]*?)<\/sub>/gi, "_{$1}")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|tr|table|section|blockquote|pre|dd|dt|label|fieldset)>/gi, "\n")
    .replace(/<(p|h[1-6]|tr|blockquote|pre|section)\b[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, "");
  const clean = decodeEntities(text)
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text: clean };
}
