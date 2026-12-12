"use client";

import { useEffect, useRef } from "react";
import type { Todo } from "../../lib/checklist";

/**
 * A block's to-do list in the Schedule's forms. Type and press Enter for the
 * next item; Backspace on an empty item removes it. Ticks work here too.
 */
export default function TodoEditor({ todos, onChange, ticks = true }: { todos: Todo[]; onChange: (todos: Todo[]) => void; ticks?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // The row to focus once the list has re-rendered (after adding or removing one).
  const focusNext = useRef<number | null>(null);
  useEffect(() => {
    if (focusNext.current == null) return;
    refs.current[focusNext.current]?.focus();
    focusNext.current = null;
  });

  const set = (i: number, patch: Partial<Todo>) => onChange(todos.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const insert = (at: number) => {
    onChange([...todos.slice(0, at), { text: "", done: false }, ...todos.slice(at)]);
    focusNext.current = at;
  };
  const remove = (i: number) => {
    onChange(todos.filter((_, j) => j !== i));
    focusNext.current = Math.max(0, i - 1);
  };

  return (
    <div className="space-y-1">
      {todos.map((t, i) => (
        <div key={i} className="group flex items-center gap-2">
          {ticks ? (
            <input
              type="checkbox"
              checked={t.done}
              onChange={(e) => set(i, { done: e.target.checked })}
              className="h-4 w-4 shrink-0 accent-[#4a7c59]"
              aria-label={`Done: ${t.text || "to-do"}`}
            />
          ) : (
            <span className="w-4 shrink-0 text-center text-faint">•</span>
          )}
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={t.text}
            onChange={(e) => set(i, { text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                insert(i + 1);
              } else if (e.key === "Backspace" && !t.text) {
                e.preventDefault();
                remove(i);
              }
            }}
            placeholder="What needs doing?"
            className={`min-w-0 flex-1 border-b border-transparent bg-transparent py-1 text-sm outline-none placeholder:text-faint focus:border-line ${t.done ? "text-faint line-through" : "text-prose"}`}
          />
          <button
            type="button"
            onClick={() => remove(i)}
            className="shrink-0 px-1 text-faint transition-opacity hover:text-prose focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
            aria-label="Remove"
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => insert(todos.length)} className="flex items-center gap-2 py-1 text-sm text-faint hover:text-prose">
        <span className="w-4 text-center">+</span> Add a to-do
      </button>
    </div>
  );
}
