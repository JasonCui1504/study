// Anki fields are HTML. The cards here use a small markup (lib/markup.ts), so
// keep line breaks, bold/italic and sub/superscripts, and drop the rest.
// Client-safe: the plain-text importer and the .apkg importer both use it.

const GREEK = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega".split(" ");
const ENTITIES: Record<string, string> = {
  nbsp: " ", lt: "<", gt: ">", quot: '"', apos: "'", amp: "&", ndash: "–", mdash: "—", hellip: "…", middot: "·", bull: "•",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", prime: "′", rarr: "→", larr: "←", harr: "↔", uarr: "↑", darr: "↓",
  rArr: "⇒", lArr: "⇐", hArr: "⇔", rlhar: "⇌", deg: "°", times: "×", divide: "÷", plusmn: "±", micro: "µ", le: "≤", ge: "≥",
  ne: "≠", asymp: "≈", approx: "≈", equiv: "≡", prop: "∝", infin: "∞", sum: "∑", radic: "√", part: "∂", Delta: "Δ",
  frac12: "½", frac14: "¼", frac34: "¾", sup2: "²", sup3: "³", sup1: "¹", copy: "©", reg: "®", trade: "™",
};
GREEK.forEach((g, i) => {
  ENTITIES[g] = String.fromCodePoint(0x3b1 + i + (i >= 17 ? 1 : 0));
  ENTITIES[g[0].toUpperCase() + g.slice(1)] = String.fromCodePoint(0x391 + i + (i >= 17 ? 1 : 0));
});

/** `image` turns an <img> with a local file name into markup ("" drops it); without it only web images are kept. */
export function fromHtml(s: string, image?: (src: string) => string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/\[sound:[^\]]*\]/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li|tr|h[1-6])>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _t, x: string) => (x.trim() ? `**${x}**` : x))
    .replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, _t, x: string) => (x.trim() ? `*${x}*` : x))
    .replace(/<sup\b[^>]*>(.*?)<\/sup>/gi, "^{$1}")
    .replace(/<sub\b[^>]*>(.*?)<\/sub>/gi, "_{$1}")
    .replace(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi, (_, a?: string, b?: string, c?: string) => {
      const src = a ?? b ?? c ?? "";
      return /^https?:\/\/[^\s)]+$/i.test(src) ? `![](${src})` : (image?.(src) ?? "");
    })
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z][a-z0-9]*);/gi, (m, n: string) => ENTITIES[n] ?? ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\*\*\s*\*\*/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
