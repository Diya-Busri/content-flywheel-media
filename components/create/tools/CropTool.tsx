import { RotateCw } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { cn } from "@/lib/utils";
import type { CropAspect } from "@/lib/creation-types";

const ASPECTS: { id: CropAspect; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "9:16", label: "9:16" },
  { id: "4:5", label: "4:5" },
  { id: "1:1", label: "1:1" },
];

export function CropTool({ selectedClipId }: { selectedClipId: string | null }) {
  const { draft, updateClip } = useCreation();
  const clip = draft.clips.find((c) => c.id === selectedClipId);

  if (!clip) {
    return <p className="px-4 py-6 text-center text-sm text-white/50">Select a clip on the timeline to crop or rotate it.</p>;
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-3">
      <div>
        <p className="mb-2 text-sm font-semibold text-white">Crop aspect</p>
        <div className="flex flex-wrap gap-2">
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => updateClip(clip.id, { cropAspect: a.id })}
              aria-pressed={clip.cropAspect === a.id}
              className={cn(
                "rounded-full px-3.5 py-2 text-sm font-semibold",
                clip.cropAspect === a.id ? "bg-accent text-accent-foreground" : "bg-white/10 text-white",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-white">Rotate</p>
        <button
          type="button"
          onClick={() => updateClip(clip.id, { rotation: (clip.rotation + 90) % 360 })}
          className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white"
        >
          <RotateCw size={15} /> Rotate 90° ({clip.rotation}°)
        </button>
      </div>
    </div>
  );
}
