"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X, ChevronRight } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { getSequenceDuration, getSequencePosition } from "@/lib/creation-engine";
import type { EditorTool } from "@/lib/creation-types";
import { EditorPreview } from "./EditorPreview";
import { ClipTimeline } from "./ClipTimeline";
import { EditorToolbar } from "./EditorToolbar";
import { ToolTray } from "./ToolTray";
import { TrimTool } from "./tools/TrimTool";
import { SpeedTool } from "./tools/SpeedTool";
import { CropTool } from "./tools/CropTool";
import { FilterTool } from "./tools/FilterTool";
import { AdjustmentTool } from "./tools/AdjustmentTool";
import { TextTool } from "./tools/TextTool";
import { CaptionTool } from "./tools/CaptionTool";
import { AudioTool } from "./tools/AudioTool";
import { DrawTool } from "./tools/DrawTool";
import { CoverTool } from "./tools/CoverTool";
import { InteractiveTool } from "./tools/InteractiveTool";

const toolTitles: Record<NonNullable<EditorTool>, string> = {
  trim: "Trim",
  split: "Split",
  reorder: "Reorder clips",
  speed: "Speed",
  crop: "Crop & rotate",
  text: "Text",
  captions: "Auto captions",
  filters: "Filters",
  adjust: "Adjust",
  audio: "Audio",
  draw: "Draw",
  cover: "Cover",
  interactive: "Interactive",
};

export function MediaEditor() {
  const router = useRouter();
  const { draft, saveDraft, setTextPostContent, splitClip } = useCreation();

  const [activeTool, setActiveTool] = useState<EditorTool>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(draft.clips[0]?.id ?? null);
  const [selectedTextLayerId, setSelectedTextLayerId] = useState<string | null>(null);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const sequenceDuration = Math.max(0.1, getSequenceDuration(draft.clips));

  useEffect(() => {
    if (!isPlaying) {
      lastTsRef.current = null;
      return;
    }
    function tick(ts: number) {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const delta = (ts - lastTsRef.current) / 1000;
      lastTsRef.current = ts;
      setPlayheadSec((prev) => {
        const next = prev + delta;
        if (next >= sequenceDuration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, sequenceDuration]);

  function handleClose() {
    saveDraft();
    router.push("/create");
  }

  function handleNext() {
    saveDraft();
    router.push("/create/details");
  }

  function handleAddClip() {
    saveDraft();
    router.push("/create/camera?mode=video");
  }

  function handleScrub(sec: number) {
    setIsPlaying(false);
    setPlayheadSec(sec);
  }

  return (
    <div className="fixed inset-0 z-[100] flex h-dvh w-full flex-col bg-black">
      <div
        className="flex items-center justify-between px-4 pb-2"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close editor"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <X size={18} />
        </button>
        <span className="truncate text-sm font-semibold text-white/80">{draft.title}</span>
        <button
          type="button"
          onClick={handleNext}
          disabled={draft.format !== "text" && draft.clips.length === 0}
          className="flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-sm font-bold text-accent-foreground disabled:opacity-40"
        >
          Next <ChevronRight size={15} />
        </button>
      </div>

      <EditorPreview
        playheadSec={playheadSec}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        selectedTextLayerId={selectedTextLayerId}
        onSelectTextLayer={setSelectedTextLayerId}
        activeClipId={selectedClipId}
      />

      {draft.format !== "text" && (
        <ClipTimeline
          activeTool={activeTool}
          playheadSec={playheadSec}
          onScrub={handleScrub}
          selectedClipId={selectedClipId}
          onSelectClip={setSelectedClipId}
          onAddClip={handleAddClip}
        />
      )}

      {activeTool && (
        <ToolTray title={toolTitles[activeTool]} onClose={() => setActiveTool(null)}>
          {activeTool === "trim" && <TrimTool selectedClipId={selectedClipId} />}
          {activeTool === "split" && (
            <SplitTray playheadSec={playheadSec} onSplit={() => {
              const position = getSequencePosition(draft.clips, playheadSec);
              if (position) {
                splitClip(position.clip.id, position.localTime);
                setActiveTool(null);
              }
            }} />
          )}
          {activeTool === "reorder" && (
            <p className="px-4 py-6 text-center text-sm text-white/50">
              Use the arrows on each clip in the timeline, or drag clips directly, to reorder them.
            </p>
          )}
          {activeTool === "speed" && <SpeedTool selectedClipId={selectedClipId} />}
          {activeTool === "crop" && <CropTool selectedClipId={selectedClipId} />}
          {activeTool === "text" &&
            (draft.format === "text" ? (
              <div className="px-4 py-3">
                <textarea
                  value={draft.textPostContent}
                  onChange={(e) => setTextPostContent(e.target.value)}
                  rows={4}
                  placeholder="Write your post..."
                  className="w-full resize-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
              </div>
            ) : (
              <TextTool selectedLayerId={selectedTextLayerId} onSelectLayer={setSelectedTextLayerId} />
            ))}
          {activeTool === "captions" && <CaptionTool playheadSec={playheadSec} />}
          {activeTool === "filters" && <FilterTool selectedClipId={selectedClipId} />}
          {activeTool === "adjust" && <AdjustmentTool selectedClipId={selectedClipId} />}
          {activeTool === "audio" && <AudioTool />}
          {activeTool === "draw" && <DrawTool />}
          {activeTool === "cover" && <CoverTool playheadSec={playheadSec} activeClipId={selectedClipId} />}
          {activeTool === "interactive" && <InteractiveTool />}
        </ToolTray>
      )}

      <EditorToolbar active={activeTool} onSelect={setActiveTool} />
    </div>
  );
}

function SplitTray({ playheadSec, onSplit }: { playheadSec: number; onSplit: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
      <p className="text-sm text-white/60">
        Scrub the timeline to where you want to cut, then split. The clip at {playheadSec.toFixed(1)}s will become two
        clips.
      </p>
      <button type="button" onClick={onSplit} className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground">
        Split at playhead
      </button>
    </div>
  );
}
