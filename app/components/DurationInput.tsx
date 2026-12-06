"use client";

import { useState } from "react";
import { inputCls } from "../ui";

/** A length as hours + minutes. Reports the total in minutes. */
export default function DurationInput({ minutes, onChange, className = "" }: { minutes: number; onChange: (minutes: number) => void; className?: string }) {
  const [h, setH] = useState(String(Math.floor(minutes / 60)));
  const [m, setM] = useState(String(minutes % 60));
  const update = (nh: string, nm: string) => {
    setH(nh);
    setM(nm);
    onChange((Number(nh) || 0) * 60 + (Number(nm) || 0));
  };
  const field = `${inputCls} w-14 px-2 text-right tabular-nums`;
  return (
    <span className={`flex items-center gap-1 text-xs text-faint ${className}`}>
      <input type="number" inputMode="numeric" min={0} max={12} value={h} onChange={(e) => update(e.target.value, m)} className={field} aria-label="Hours" />
      h
      <input type="number" inputMode="numeric" min={0} max={59} step={5} value={m} onChange={(e) => update(h, e.target.value)} className={`${field} ml-1`} aria-label="Minutes" />
      m
    </span>
  );
}
