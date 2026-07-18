import { RotateCcw } from "lucide-react";
import { useCreation } from "@/lib/creation-context";
import { defaultAdjustments } from "@/lib/creation-types";
import type { AdjustmentValues } from "@/lib/creation-types";

const CONTROLS: { key: keyof AdjustmentValues; label: string; min: number; max: number }[] = [
  { key: "brightness", label: "Brightness", min: -100, max: 100 },
  { key: "contrast", label: "Contrast", min: -100, max: 100 },
  { key: "saturation", label: "Saturation", min: -100, max: 100 },
  { key: "warmth", label: "Warmth", min: -100, max: 100 },
  { key: "highlights", label: "Highlights", min: -100, max: 100 },
  { key: "shadows", label: "Shadows", min: -100, max: 100 },
  { key: "sharpness", label: "Sharpness", min: -100, max: 100 },
  { key: "vignette", label: "Vignette", min: 0, max: 100 },
];

export function AdjustmentTool({ selectedClipId }: { selectedClipId: string | null }) {
  const { draft, updateClip } = useCreation();
  const clip = draft.clips.find((c) => c.id === selectedClipId);

  if (!clip) {
    return <p className="px-4 py-6 text-center text-sm text-white/50">Select a clip on the timeline to adjust it.</p>;
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">Adjust</p>
        <button
          type="button"
          onClick={() => updateClip(clip.id, { adjustments: { ...defaultAdjustments } })}
          className="flex items-center gap-1 text-xs font-medium text-white/60"
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>
      <div className="grid max-h-56 grid-cols-1 gap-3 overflow-y-auto no-scrollbar pr-1">
        {CONTROLS.map(({ key, label, min, max }) => (
          <label key={key} className="flex flex-col gap-1">
            <span className="flex items-center justify-between text-xs text-white/70">
              {label}
              <span className="tabular-nums text-white/50">{clip.adjustments[key]}</span>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              value={clip.adjustments[key]}
              onChange={(e) =>
                updateClip(clip.id, { adjustments: { ...clip.adjustments, [key]: Number(e.target.value) } })
              }
              aria-label={label}
              className="h-1.5 w-full appearance-none rounded-full bg-white/20 accent-accent"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
