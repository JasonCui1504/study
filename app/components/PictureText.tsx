"use client";

import { useEffect, useRef, useState } from "react";
import { uploadImage } from "../../lib/anki-media";
import { mediaHashes, mediaMarkup } from "../../lib/media";
import { errMsg, ghostCls, inputCls } from "../ui";

/** A text box that also takes pictures: paste or drop one in, or use the button. Shows small copies underneath. */
export default function PictureText({ value, onChange, rows, label, className = "" }: { value: string; onChange: (v: string) => void; rows: number; label: string; className?: string }) {
  const box = useRef<HTMLTextAreaElement>(null);
  // An upload can finish after other fields were edited, so it must save through the newest handler.
  const save = useRef(onChange);
  useEffect(() => {
    save.current = onChange;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hashes = [...new Set(mediaHashes(value))];

  async function add(files: File[]) {
    setBusy(true);
    setError("");
    try {
      const marks: string[] = [];
      for (const f of files) marks.push(mediaMarkup(await uploadImage(f)));
      // Read the box again: it may have been typed in during the upload.
      const el = box.current;
      if (!el) return;
      const before = el.value.slice(0, el.selectionStart);
      const after = el.value.slice(el.selectionEnd);
      save.current(`${before}${before && !before.endsWith("\n") ? "\n" : ""}${marks.join("\n")}${after && !after.startsWith("\n") ? "\n" : ""}${after}`);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  const pictures = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => f.type.startsWith("image/"));

  return (
    <div className="min-w-0 flex-1">
      <textarea
        ref={box}
        value={value}
        rows={rows}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onPaste={(e) => {
          const files = pictures(e.clipboardData.files);
          // Word and web pages put a picture of the text on the clipboard too; keep the text.
          if (!files.length || e.clipboardData.getData("text/plain").trim()) return;
          e.preventDefault();
          void add(files);
        }}
        onDrop={(e) => {
          const files = pictures(e.dataTransfer.files);
          if (!files.length) return;
          e.preventDefault();
          void add(files);
        }}
        className={`${inputCls} block w-full ${className}`}
      />
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className={`${ghostCls} cursor-pointer rounded focus-within:text-prose focus-within:underline`}>
          {busy ? "Adding picture…" : "+ Picture"}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            aria-label={`Add a picture: ${label}`}
            className="sr-only"
            onChange={(e) => {
              const files = pictures(e.target.files);
              e.target.value = "";
              if (files.length) void add(files);
            }}
          />
        </label>
        {hashes.map((h) => (
          <span key={h} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, already sized for the screen */}
            <img src={`/api/media/${h}`} alt="Picture in this text" className="h-14 rounded border border-line bg-white object-contain" />
            <button
              type="button"
              onClick={() => onChange(value.replaceAll(mediaMarkup(h), "").replace(/\n{3,}/g, "\n\n").trim())}
              className="absolute top-0 right-0 rounded-bl bg-canvas/90 px-1.5 text-sm text-faint hover:text-prose"
              aria-label="Remove picture"
            >
              ×
            </button>
          </span>
        ))}
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
    </div>
  );
}
