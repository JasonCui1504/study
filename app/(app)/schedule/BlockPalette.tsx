"use client";

import { useState } from "react";
import { BLOCK_GROUPS, blockBackground, blockColor, type BlockTemplate } from "../../../lib/blocks";
import { hm } from "../../../lib/time";
import BlockForm from "./BlockForm";

/**
 * The block being dragged out of the palette. Browsers hide drag data until
 * the drop, so the week view reads this to draw a correctly sized preview
 * under the pointer while the block is still in the air.
 */
export const paletteDrag: { block: BlockTemplate | null } = { block: null };

// An empty drag image: the week view's own preview stands in for the browser's ghost.
let blankImage: HTMLImageElement | null = null;
function blank(): HTMLImageElement {
  if (!blankImage) {
    blankImage = new Image();
    blankImage.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  }
  return blankImage;
}

/**
 * The building blocks: drag one onto the calendar, or tap it and then tap a
 * time (works on phones). Built-in blocks follow common study advice and can be edited; "+ New
 * block" makes your own.
 */
export default function BlockPalette({
  blocks,
  armed,
  onArm,
}: {
  blocks: BlockTemplate[];
  armed: string | null;
  onArm: (key: string | null) => void;
}) {
  const [editing, setEditing] = useState<Partial<BlockTemplate> | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const groups = BLOCK_GROUPS.map((g) => ({ g, list: blocks.filter((b) => b.group === g) })).filter((x) => x.list.length || x.g === "Your blocks");

  return (
    <aside className="select-none rounded-lg border border-line bg-surface p-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
      <div className="mb-2 flex items-center">
        <h2 className="text-sm font-medium text-prose">Blocks</h2>
        <button onClick={() => setEditing({})} className="ml-auto text-xs text-accent hover:text-prose">
          + New block
        </button>
      </div>
      <p className="mb-3 text-[11px] leading-snug text-faint">Drag onto the calendar, or tap a block and then tap a day or time.</p>
      <div className="space-y-3">
        {groups.map(({ g, list }) => {
          const collapsed = open[g] === false;
          return (
            <div key={g}>
              <button onClick={() => setOpen({ ...open, [g]: collapsed })} className="flex w-full items-center text-[10px] uppercase tracking-widest text-faint hover:text-subtle">
                {g}
                <span className="ml-auto">{collapsed ? "+" : "−"}</span>
              </button>
              {!collapsed && (
                <ul className="mt-1 grid grid-cols-2 gap-1 lg:grid-cols-1">
                  {list.map((b) => (
                    <li key={b.key}>
                      <div
                        draggable
                        onDragStart={(e) => {
                          window.getSelection()?.removeAllRanges();
                          e.dataTransfer.setData("text/block", b.key);
                          e.dataTransfer.effectAllowed = "copy";
                          paletteDrag.block = b;
                          // Over the week grid the sized preview shows where it lands; keep a small ghost elsewhere.
                          if (document.querySelector("[data-cols]")) e.dataTransfer.setDragImage(blank(), 0, 0);
                        }}
                        onDragEnd={() => {
                          paletteDrag.block = null;
                          window.dispatchEvent(new Event("palette:dragend"));
                        }}
                        onClick={() => onArm(armed === b.key ? null : b.key)}
                        title={b.notes}
                        className={`group flex cursor-grab items-center gap-2 rounded px-2 py-1.5 text-xs text-prose transition-shadow active:cursor-grabbing ${
                          armed === b.key ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-faint/50"
                        }`}
                        style={{ background: blockBackground(b, "2e"), borderLeft: `3px solid ${blockColor(b)}` }}
                      >
                        <span className="min-w-0 flex-1 truncate">{b.name}</span>
                        <span className="shrink-0 tabular-nums text-[10px] text-faint">{hm(b.duration_min)}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing(b);
                          }}
                          className="shrink-0 text-faint opacity-40 hover:text-prose group-hover:opacity-100"
                          aria-label={`Edit ${b.name}`}
                          title={b.edited ? "Edit (changed from the default)" : "Edit"}
                        >
                          ✎
                        </button>
                      </div>
                    </li>
                  ))}
                  {g === "Your blocks" && !list.length && (
                    <li className="col-span-2 text-[11px] text-faint lg:col-span-1">
                      None yet.{" "}
                      <button onClick={() => setEditing({})} className="underline hover:text-prose">
                        Make one
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {editing && <BlockForm block={editing} onClose={() => setEditing(null)} />}
    </aside>
  );
}
