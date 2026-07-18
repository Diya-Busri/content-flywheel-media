import { useCreation } from "@/lib/creation-context";
import { cn } from "@/lib/utils";

const SPEED_PRESETS = [0.3, 0.5, 1, 1.5, 2, 3];

export function SpeedTool({ selectedClipId }: { selectedClipId: string | null }) {
  const { draft, updateClip } = useCreation();
  const clip = draft.clips.find((c) => c.id === selectedClipId);

  if (!clip) {
    return <p className="px-4 py-6 text-center text-sm text-white/50">Select a clip on the timeline to change its speed.</p>;
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <p className="text-sm font-semibold text-white">Clip speed</p>
      <div className="flex flex-wrap gap-2">
        {SPEED_PRESETS.map((speed) => (
          <button
            key={speed}
            type="button"
            onClick={() => updateClip(clip.id, { speed })}
            aria-pressed={clip.speed === speed}
            className={cn(
              "rounded-full px-3.5 py-2 text-sm font-semibold",
              clip.speed === speed ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
            )}
          >
            {speed}x
          </button>
        ))}
      </div>
      <p className="text-xs text-white/50">
        Speed changes the preview&apos;s playback rate in real time. Final export speed changes are simulated in this
        prototype.
      </p>
    </div>
  );
}
