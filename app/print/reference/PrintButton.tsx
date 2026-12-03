"use client";

/** Opens the browser's print dialog, where "Save as PDF" makes the file. */
export default function PrintButton() {
  return (
    <button onClick={() => window.print()} className="ml-auto rounded bg-[#1f5c3a] px-3 py-1 font-medium text-white hover:bg-[#174a2e]">
      Save as PDF
    </button>
  );
}
