import { parseDelimited } from "./delimited";

// Turns practice questions copied from the web (or a file) into structured
// questions for the editor to check before saving. Client-safe. Understands:
//
//   Plain text, as most sites and PDFs copy:
//     Passage I            ← optional; text before the first question is the passage
//     …passage text…
//     1. Which of the following…
//     A. first choice       (also "A)", "(A)", "a." and all choices on one line)
//     B. second choice
//     Answer: B             (also "Correct answer: B", "Ans: (B)", "The answer is B")
//     Explanation: …        (also "Solution:", "Rationale:"; anything after the answer line)
//   An answer key at the end:  "Answer key"  then  "1. B  2. D  3. A" (any layout)
//   A choice marked right in place: "*C. …", "C. … ✓", "C. … (correct)"
//   JSON: an array of {question|stem, choices|options (array or {A: …}), answer, explanation, passage}
//   CSV/TSV with a header row: question, A, B, C, D (or choice 1…), answer, explanation, passage

export type ParsedQuestion = {
  passage: string;
  stem: string;
  choices: string[];
  answer: number | null;
  explanation: string;
  /** What the parser wasn't sure about, for the editor to flag. */
  warnings: string[];
};

const LETTERS = "ABCDEFGHIJ";
const letterIndex = (s: string) => LETTERS.indexOf(s.trim().toUpperCase().replace(/[^A-J]/g, "").charAt(0));

/** Reads an answer given as a letter, a 1-based number, a 0-based index, or the choice text itself. */
function answerOf(v: unknown, choices: string[], zeroBased = false): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const i = zeroBased ? v : v - 1;
    return i >= 0 && i < choices.length ? i : null;
  }
  const s = String(v).trim();
  if (/^\(?[A-Ja-j]\)?\.?$/.test(s)) {
    const i = letterIndex(s);
    return i < choices.length ? i : null;
  }
  if (/^\d+$/.test(s)) return answerOf(Number(s), choices, zeroBased);
  const i = choices.findIndex((c) => c.trim().toLowerCase() === s.toLowerCase());
  return i === -1 ? null : i;
}

function finish(q: Omit<ParsedQuestion, "warnings">): ParsedQuestion {
  const warnings: string[] = [];
  if (!q.stem.trim()) warnings.push("No question text found");
  if (q.choices.length === 1) warnings.push("Only one answer choice found");
  if (q.choices.length >= 2 && q.answer == null) warnings.push("No correct answer marked");
  return { ...q, stem: q.stem.trim(), passage: q.passage.trim(), explanation: q.explanation.trim(), choices: q.choices.map((c) => c.trim()), warnings };
}

// ─── JSON ───────────────────────────────────────────────────────

function fromJson(data: unknown): ParsedQuestion[] {
  const list = Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { questions?: unknown }).questions) ? (data as { questions: unknown[] }).questions : [data];
  return list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((o) => {
      const pick = (...keys: string[]) => keys.map((k) => o[k]).find((v) => v != null && v !== "");
      const rawChoices = pick("choices", "options", "answers", "answer_choices");
      let choices: string[] = [];
      if (Array.isArray(rawChoices)) choices = rawChoices.map((c) => (typeof c === "object" && c ? String((c as Record<string, unknown>).text ?? "") : String(c)));
      else if (rawChoices && typeof rawChoices === "object") choices = Object.values(rawChoices as Record<string, unknown>).map(String);
      // Choices marked {text, correct: true}
      let answer: number | null = null;
      if (Array.isArray(rawChoices)) {
        const i = rawChoices.findIndex((c) => c && typeof c === "object" && ((c as Record<string, unknown>).correct === true || (c as Record<string, unknown>).isCorrect === true));
        if (i !== -1) answer = i;
      }
      const ans = pick("answer", "correct", "correct_answer", "correctAnswer", "key");
      if (answer == null) answer = answerOf(ans, choices, pick("answer_index", "answerIndex") != null);
      const idx = pick("answer_index", "answerIndex");
      if (answer == null && typeof idx === "number") answer = answerOf(idx, choices, true);
      return finish({
        passage: String(pick("passage", "context") ?? ""),
        stem: String(pick("question", "stem", "prompt", "text") ?? ""),
        choices,
        answer,
        explanation: String(pick("explanation", "solution", "rationale") ?? ""),
      });
    });
}

// ─── CSV / TSV ──────────────────────────────────────────────────

function fromTable(text: string): ParsedQuestion[] | null {
  const first = text.split("\n", 1)[0];
  const delim = first.includes("\t") ? "\t" : ",";
  const rows = parseDelimited(text, delim).filter((r) => r.some((f) => f.trim()));
  if (rows.length < 2) return null;
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: RegExp[]) => head.findIndex((h) => names.some((n) => n.test(h)));
  const qi = col(/^(question|stem|prompt)/);
  if (qi === -1) return null;
  const choiceCols = head
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => /^(choice|option)\s*[a-j1-9]$/.test(h) || /^[a-j]$/.test(h))
    .map(({ i }) => i);
  const ai = col(/^(answer|correct|key)/);
  const ei = col(/^(explanation|solution|rationale)/);
  const pi = col(/^passage/);
  return rows.slice(1).map((r) => {
    const choices = choiceCols.map((i) => (r[i] ?? "").trim()).filter(Boolean);
    return finish({
      passage: pi === -1 ? "" : r[pi] ?? "",
      stem: r[qi] ?? "",
      choices,
      answer: ai === -1 ? null : answerOf(r[ai], choices),
      explanation: ei === -1 ? "" : r[ei] ?? "",
    });
  });
}

// ─── Plain text ─────────────────────────────────────────────────

const Q_START = /^\s*(?:Q(?:uestion)?\.?\s*#?\s*)?(\d{1,3})\s*[.):]\s*(.*)$|^\s*Question\s+#?(\d{1,3})\b[.:)]?\s*(.*)$/i;
const CHOICE = /^\s*(\*?)\s*\(?([A-Ja-j])\s*[.):]\s*(.*)$|^\s*(\*?)\s*\(([A-Ja-j])\)\s*(.*)$/;
const ANSWER = /^\s*(?:the\s+)?(?:correct\s+)?(?:answer|ans|key)(?:\s+is)?\s*[:\-–=]?\s*(?:choice\s+)?\(?([A-Ja-j])\)?(?:[.):\s]|$)(.*)$/i;
const EXPLAIN = /^\s*(?:explanation|solution|rationale|reasoning)\s*[:\-–]?\s*(.*)$/i;
const PASSAGE = /^\s*passage\s+(?:[IVX]+|\d+)\b[.:)]?\s*(.*)$/i;
const KEY_HEADER = /^\s*(?:answer\s+key|answers)\s*:?\s*$/i;
const RIGHT_MARK = /\s*(?:✓|✔|\(correct\)|\[correct\]|←\s*correct)\s*$/i;

/** "A) one B) two C) three D) four" on one line → separate choice lines. */
function splitInlineChoices(line: string): string[] {
  const marks = [...line.matchAll(/(?:^|\s)\(?([A-J])[.)]\s+/g)];
  if (marks.length < 3) return [line];
  const letters = marks.map((m) => m[1]).join("");
  if (!LETTERS.startsWith(letters)) return [line];
  const out: string[] = [];
  const first = marks[0].index! + (marks[0][0].startsWith(" ") ? 1 : 0);
  if (first > 0) out.push(line.slice(0, first));
  marks.forEach((m, i) => {
    const start = m.index! + (m[0].startsWith(" ") ? 1 : 0);
    const end = i + 1 < marks.length ? marks[i + 1].index! : line.length;
    out.push(line.slice(start, end).trim());
  });
  return out;
}

function fromText(raw: string, leadingPassage = true): ParsedQuestion[] {
  let lines = raw.split("\n").flatMap(splitInlineChoices);

  // A trailing answer key: "Answer key" then any "1. B" / "1-B" / "1) (B)" pairs.
  const key = new Map<number, number>();
  const ki = lines.findIndex((l) => KEY_HEADER.test(l));
  if (ki !== -1) {
    for (const m of lines.slice(ki + 1).join(" ").matchAll(/(\d{1,3})\s*[.):\-–]?\s*\(?([A-Ja-j])\)?(?![a-z])/g)) key.set(Number(m[1]), letterIndex(m[2]));
    lines = lines.slice(0, ki);
  }

  type Draft = { num: number; passage: string; stem: string[]; choices: string[]; answer: number | null; explanation: string[]; part: "stem" | "choices" | "explanation" };
  const out: Draft[] = [];
  let passage: string[] = [];
  let currentPassage = "";
  // Text before the first question only counts as a passage when asked (a fetched page's menus aren't one) or after a "Passage" header.
  let explicit = leadingPassage;
  let q: Draft | null = null;

  for (const line of lines) {
    const pm = line.match(PASSAGE);
    if (pm) {
      // A new passage starts a new group.
      if (q) out.push(q);
      q = null;
      passage = pm[1] ? [pm[1]] : [];
      currentPassage = "";
      explicit = true;
      continue;
    }
    const qm = line.match(Q_START);
    // A numbered line starts a question unless we're mid-choices and it looks like part of a list in a choice.
    if (qm && !(q && q.part === "choices" && /^\s*[IVX]+\./.test(line))) {
      if (q) out.push(q);
      if (passage.length) {
        currentPassage = explicit ? passage.join("\n").trim() : "";
        passage = [];
      }
      q = { num: Number(qm[1] ?? qm[3]), passage: currentPassage, stem: [qm[2] ?? qm[4] ?? ""], choices: [], answer: null, explanation: [], part: "stem" };
      continue;
    }
    if (!q) {
      passage.push(line);
      continue;
    }
    if (q.part !== "explanation") {
      const am = line.match(ANSWER);
      if (am && (q.choices.length || /answer|key/i.test(line))) {
        q.answer = letterIndex(am[1]);
        q.part = "explanation";
        const rest = am[2].replace(EXPLAIN, "$1").trim();
        if (rest) q.explanation.push(rest);
        continue;
      }
      const em = line.match(EXPLAIN);
      if (em && q.choices.length) {
        q.part = "explanation";
        if (em[1]) q.explanation.push(em[1]);
        continue;
      }
      const cm = line.match(CHOICE);
      // Choice A stuck on the end of the question line ("Which is…? a. x"), found once B shows up.
      if (cm && !q.choices.length && (cm[2] ?? cm[5]).toUpperCase() === "B") {
        const last = q.stem[q.stem.length - 1] ?? "";
        const split = last.match(/^(.*?)\s+\(?[Aa][.)]\s+(.+)$/);
        if (split) {
          q.stem[q.stem.length - 1] = split[1];
          q.choices.push(split[2]);
        }
      }
      if (cm) {
        const star = cm[1] || cm[4];
        const letter = (cm[2] ?? cm[5]).toUpperCase();
        let text = cm[3] ?? cm[6] ?? "";
        // Only the next letter in sequence counts, so "a. " inside a stem isn't mistaken for a choice.
        if (LETTERS.indexOf(letter) === q.choices.length) {
          q.part = "choices";
          if (star || RIGHT_MARK.test(text)) q.answer = q.choices.length;
          text = text.replace(RIGHT_MARK, "");
          q.choices.push(text);
          continue;
        }
      }
      if (q.part === "choices") {
        if (!line.trim()) continue;
        // A figure after the choices belongs with the question, not the last choice.
        if (/^!\[[^\]]*\]\([^)]+\)$/.test(line.trim())) {
          q.stem.push(line.trim());
          continue;
        }
        q.choices[q.choices.length - 1] += `\n${line.trim()}`;
      } else {
        q.stem.push(line);
      }
    } else {
      // Drop an "Explanation:" label on the first line with text.
      q.explanation.push(q.explanation.some((l) => l.trim()) ? line : line.replace(EXPLAIN, "$1"));
    }
  }
  if (q) out.push(q);

  return out.map((d) =>
    finish({
      passage: d.passage,
      stem: d.stem.join("\n").replace(/\n{3,}/g, "\n\n"),
      choices: d.choices,
      answer: d.answer ?? (key.has(d.num) && key.get(d.num)! < d.choices.length ? key.get(d.num)! : null),
      explanation: d.explanation.join("\n").replace(/\n{3,}/g, "\n\n"),
    })
  );
}

export function parseQuestions(input: string, { leadingPassage = true }: { leadingPassage?: boolean } = {}): ParsedQuestion[] {
  const text = input
    .replace(/\r\n?/g, "\n")
    .replace(/[   ]/g, " ")
    .replace(/[​﻿]/g, "")
    .trim();
  if (!text) return [];
  if (/^[[{]/.test(text)) {
    try {
      return fromJson(JSON.parse(text));
    } catch {
      // not JSON after all
    }
  }
  if (/^[^\n]*\b(question|stem|prompt)\b[^\n]*[,\t]/i.test(text)) {
    const t = fromTable(text);
    if (t) return t;
  }
  const qs = fromText(text, leadingPassage);
  // No numbered questions: treat the whole thing as one question so nothing is lost.
  if (!qs.length) return [fromText(`1. ${text}`)[0]];
  return qs;
}
