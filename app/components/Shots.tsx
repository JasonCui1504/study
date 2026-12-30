"use client";

import { useEffect, useRef, useState } from "react";
import { uploadImage } from "../../lib/anki-media";
import { errMsg, ghostCls } from "../ui";

const src = (hash: string) => `/api/media/${hash}`;

/** Saved screenshots, shown in full (tap to enlarge, see ImageZoom). */
export function Shots({ images }: { images: string }) {
  if (!images) return null;
  return (
    <div className="card-body">
      {images.split(" ").map((h) => (
        // eslint-disable-next-line @next/next/no-img-element -- private, already sized for the screen
        <img key={h} src={src(h)} alt="Screenshot of the question" className="card-img" />
      ))}
    </div>
  );
}

/** Add screenshots by pasting, dropping or choosing files (or the camera on a phone). */
export function ShotPicker({ images, onChange, onBusy }: { images: string[]; onChange: (images: string[]) => void; onBusy?: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(images);
  useEffect(() => {
    latest.current = images;
  });

  async function add(files: File[]) {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (!pics.length) return;
    setBusy(true);
    onBusy?.(true);
    setError("");
    try {
      for (const f of pics) {
        const hash = await uploadImage(f);
        latest.current = [...new Set([...latest.current, hash])];
        onChange(latest.current);
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  useEffect(() => {
    // Anywhere in the form: a pasted picture is a screenshot; pasted text goes where the cursor is.
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.some((f) => f.type.startsWith("image/"))) return;
      e.preventDefault();
      void add(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void add([...e.dataTransfer.files]);
        }}
        className={`flex cursor-pointer items-center justify-center rounded border border-dashed px-3 py-3 text-center text-sm focus-within:border-accent ${over ? "border-accent bg-lift text-prose" : "border-line text-subtle hover:border-faint"}`}
      >
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            void add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        {busy ? "Adding…" : images.length ? "+ Another screenshot" : "📷 Paste, drop or choose a screenshot"}
      </label>
      {images.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {images.map((h) => (
            <li key={h} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, already sized for the screen */}
              <img src={src(h)} alt="Screenshot" className="h-20 rounded border border-line bg-white object-contain" />
              <button type="button" onClick={() => onChange(images.filter((x) => x !== h))} className={`${ghostCls} absolute top-0 right-0 rounded-bl bg-canvas/90 px-2 py-0.5 text-sm`} aria-label="Remove screenshot">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-sm text-red-400">{error}</p>}
    </div>
  );
}
