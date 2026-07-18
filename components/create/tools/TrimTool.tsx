import { RotateCcw } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { clipEffectiveDuration } from "@/lib/creation-engine";

export function TrimTool({ selectedClipId }: { selectedClipId: string | null }) {
  const { draft, updateClip } = useCreation();
  const clip = draft.clips.find((c) => c.id === selectedClipId);

  if (!clip) {
    return <p className="px-4 py-6 text-center text-sm text-white/50">Select a clip on the timeline to trim it.</p>;
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">Trim clip</p>
        <button
          type="button"
          onClick={() => updateClip(clip.id, { trimStart: 0, trimEnd: clip.durationSec })}
          className="flex items-center gap-1 text-xs font-medium text-white/60"
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>
      <p className="text-xs text-white/50">Drag the lime handles on the timeline below to set the start and end.</p>
      <div className="flex items-center justify-between text-xs text-white/70">
        <span>Start {clip.trimStart.toFixed(1)}s</span>
        <span>Playing {clipEffectiveDuration(clip).toFixed(1)}s</span>
        <span>End {clip.trimEnd.toFixed(1)}s</span>
      </div>
    </div>
  );
}
