"use client";

import { useEffect, useState } from "react";

/** Tap any card image to see it full size. */
export default function ImageZoom() {
  const [src, setSrc] = useState("");
  useEffect(() => {
    // Capture phase, so tapping the picture doesn't also flip the card under it.
    const onClick = (e: MouseEvent) => {
      const el = e.target;
      if (!(el instanceof HTMLImageElement) || !el.classList.contains("card-img")) return;
      e.preventDefault();
      e.stopPropagation();
      setSrc(el.src);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setSrc("");
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [src]);
  if (!src) return null;
  return (
    <div className="fixed inset-0 z-[90] overflow-auto bg-black/85 p-2" onClick={() => setSrc("")} role="dialog" aria-label="Image, full size">
      <div className="flex min-h-full min-w-fit items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- shown at its own size */}
        <img src={src} alt="" className="w-full max-w-5xl bg-white max-sm:w-[180vw] max-sm:max-w-none" />
      </div>
    </div>
  );
}
