"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { Plus, ArrowUp, ArrowDown, Undo2, Redo2, Video, ImageIcon } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { clipEffectiveDuration, clipStartOffset, getSequenceDuration } from "@/lib/creation-engine";
import { cn } from "@/lib/utils";
import type { EditorTool, MediaClip } from "@/lib/creation-types";

const PX_PER_SEC = 36;

function formatSec(sec: number): string {
  return `${sec.toFixed(1)}s`;
}

interface ClipTimelineProps {
  activeTool: EditorTool;
  playheadSec: number;
  onScrub: (sec: number) => void;
  selectedClipId: string | null;
  onSelectClip: (id: string | null) => void;
  onAddClip: () => void;
}

export function ClipTimeline({ activeTool, playheadSec, onScrub, selectedClipId, onSelectClip, onAddClip }: ClipTimelineProps) {
  const { draft, updateClip, reorderClips, canUndo, canRedo, undo, redo } = useCreation();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragClipIndex = useRef<number | null>(null);
  const [trimDrag, setTrimDrag] = useState<{ clipId: string; edge: "start" | "end" } | null>(null);

  const totalDuration = getSequenceDuration(draft.clips);
  const trackWidth = Math.max(240, totalDuration * PX_PER_SEC);

  function handleTrackClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left + (trackRef.current?.scrollLeft ?? 0);
    onScrub(Math.max(0, Math.min(totalDuration, x / PX_PER_SEC)));
  }

  function startTrimDrag(clipId: string, edge: "start" | "end") {
    if (activeTool !== "trim") return;
    setTrimDrag({ clipId, edge });
  }

  function handleTrimMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!trimDrag) return;
    const clip = draft.clips.find((c) => c.id === trimDrag.clipId);
    const rect = trackRef.current?.getBoundingClientRect();
    if (!clip || !rect) return;
    const offset = clipStartOffset(draft.clips, draft.clips.findIndex((c) => c.id === clip.id));
    const x = e.clientX - rect.left + (trackRef.current?.scrollLeft ?? 0);
    const localSec = Math.max(0, Math.min(clip.durationSec, (x / PX_PER_SEC - offset) * clip.speed));

    if (trimDrag.edge === "start") {
      updateClip(clip.id, { trimStart: Math.min(localSec, clip.trimEnd - 0.2) });
    } else {
      updateClip(clip.id, { trimEnd: Math.max(localSec, clip.trimStart + 0.2) });
    }
  }

  function moveClip(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.clips.length) return;
    reorderClips(index, target);
  }

  return (
    <div className="border-t border-white/10 bg-black">
      <div className="flex items-center justify-between px-3 pt-2">
        <span className="text-[11px] font-medium text-white/50">
          {formatSec(totalDuration)} total · {draft.clips.length} clip{draft.clips.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 disabled:opacity-30"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/70 disabled:opacity-30"
          >
            <Redo2 size={14} />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        onClick={handleTrackClick}
        onPointerMove={handleTrimMove}
        onPointerUp={() => setTrimDrag(null)}
        onPointerLeave={() => setTrimDrag(null)}
        className="relative mt-2 overflow-x-auto px-3 pb-3 no-scrollbar"
      >
        <div className="relative flex h-16 items-stretch gap-0.5" style={{ width: trackWidth }}>
          {draft.clips.map((clip, index) => {
            const widthPx = Math.max(24, clipEffectiveDuration(clip) * PX_PER_SEC);
            const selected = clip.id === selectedClipId;
            return (
              <div
                key={clip.id}
                draggable
                onDragStart={() => {
                  dragClipIndex.current = index;
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragClipIndex.current !== null && dragClipIndex.current !== index) {
                    reorderClips(dragClipIndex.current, index);
                  }
                  dragClipIndex.current = null;
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectClip(clip.id);
                }}
                className={cn(
                  "relative shrink-0 cursor-pointer overflow-hidden rounded-sm border",
                  selected ? "border-accent" : "border-white/10",
                )}
                style={{ width: widthPx }}
              >
                <ClipThumb clip={clip} />
                <span className="absolute bottom-0.5 right-1 rounded bg-black/60 px-1 text-[9px] font-medium text-white">
                  {formatSec(clipEffectiveDuration(clip))}
                </span>

                {activeTool === "reorder" && (
                  <div className="absolute inset-0 flex items-center justify-center gap-1 bg-black/60">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveClip(index, -1);
                      }}
                      aria-label={`Move clip ${index + 1} earlier`}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveClip(index, 1);
                      }}
                      aria-label={`Move clip ${index + 1} later`}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-white"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </div>
                )}

                {activeTool === "trim" && selected && (
                  <>
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        startTrimDrag(clip.id, "start");
                      }}
                      className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-accent"
                    />
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        startTrimDrag(clip.id, "end");
                      }}
                      className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-accent"
                    />
                  </>
                )}
              </div>
            );
          })}

          {draft.textLayers.length > 0 && (
            <div className="pointer-events-none absolute -bottom-5 left-0 flex h-3 items-center">
              {draft.textLayers.map((layer) => (
                <div
                  key={layer.id}
                  className="absolute h-2.5 rounded-full bg-info/70"
                  style={{ left: layer.startSec * PX_PER_SEC, width: Math.max(8, layer.durationSec * PX_PER_SEC) }}
                  title={layer.text}
                />
              ))}
            </div>
          )}

          <div
            className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent"
            style={{ left: playheadSec * PX_PER_SEC }}
          />
        </div>
      </div>

      <div className="flex items-center justify-center pb-3">
        <button
          type="button"
          onClick={onAddClip}
          className="flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white"
        >
          <Plus size={13} /> Add clip
        </button>
      </div>
    </div>
  );
}

function ClipThumb({ clip }: { clip: MediaClip }) {
  if (clip.kind === "photo") {
    return (
      <div className="relative h-full w-full bg-surface-2">
        <Image src={clip.url} alt="" fill sizes="80px" className="object-cover" unoptimized />
        <ImageIcon size={10} className="absolute left-1 top-1 text-white/80" />
      </div>
    );
  }
  return (
    <div className="relative h-full w-full bg-surface-2">
      <video src={clip.url} className="h-full w-full object-cover" muted playsInline preload="metadata" />
      <Video size={10} className="absolute left-1 top-1 text-white/80" />
    </div>
  );
}
