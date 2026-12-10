"use client";

import { useState } from "react";

/** Copy the report as plain text, and open the print dialog (where "Save as PDF" makes the file). */
export default function ReportActions({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy the report:", text);
    }
  }
  return (
    <span className="ml-auto flex gap-2">
      <button onClick={copy} className="rounded border border-[#bbb] px-3 py-1 text-[#333] hover:border-[#555] hover:text-black">
        {copied ? "Copied" : "Copy as text"}
      </button>
      <button onClick={() => window.print()} className="rounded bg-[#1f5c3a] px-3 py-1 font-medium text-white hover:bg-[#174a2e]">
        Save as PDF
      </button>
    </span>
  );
}
