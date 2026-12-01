import { lookup } from "dns/promises";
import { isIP } from "net";
import { htmlToText } from "../../../../lib/html-text";
import { bad, body, route, str } from "../../../../lib/route";

// Fetches a web page and returns its text, so questions on it can be pasted
// into the importer for checking. Only public http(s) addresses: anything that
// resolves to a private, loopback or link-local address is refused, and each
// redirect is checked the same way.

const MAX_BYTES = 3_000_000;

function privateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return privateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw bad("That isn't a valid web address");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw bad("Only http and https pages can be fetched");
  if (url.port && url.port !== "80" && url.port !== "443") throw bad("That address uses an unusual port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw bad("Couldn't find that website");
  if (addrs.some((a) => privateIp(a.address))) throw bad("That address isn't on the public internet");
  return url;
}

export const POST = route(async (request) => {
  const b = await body(request);
  let url = await checkUrl(str(b.url));
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(12_000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StudyImporter/1.0)", Accept: "text/html,text/plain,application/json;q=0.9,*/*;q=0.5" },
    }).catch((err) => {
      throw bad(err?.name === "TimeoutError" ? "The page took too long to respond" : "Couldn't reach that page");
    });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = await checkUrl(new URL(loc, url).href);
      continue;
    }
    break;
  }
  if (!res || !res.ok) throw bad(`The page answered with an error (${res?.status ?? "no response"}). If it needs a login, copy the questions and paste them instead.`);
  const type = res.headers.get("content-type") ?? "";
  if (!/text|json|xml/.test(type)) throw bad("That link isn't a web page. For a PDF, open it and copy the text instead.");
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) throw bad("That page is too big to import");
  const raw = new TextDecoder().decode(buf);
  if (/json/.test(type)) return { title: "", text: raw, url: url.href };
  const { title, text } = /html|xml/.test(type) ? htmlToText(raw, url.href) : { title: "", text: raw };
  if (text.length < 40)
    throw bad("That page has almost no text without JavaScript (common for question banks behind a login). Copy the questions from your browser and paste them instead.");
  return { title, text: text.slice(0, 200_000), url: url.href };
});
