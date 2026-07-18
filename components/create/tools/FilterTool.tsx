import { useCreation } from "@/lib/creation-context";
import { filterPresetCss } from "@/lib/creation-engine";
import { cn } from "@/lib/utils";
import type { FilterId } from "@/lib/creation-types";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "clean", label: "Clean" },
  { id: "warm", label: "Warm" },
  { id: "cool", label: "Cool" },
  { id: "film", label: "Film" },
  { id: "dream", label: "Dream" },
  { id: "mono", label: "Mono" },
  { id: "vivid", label: "Vivid" },
];

export function FilterTool({ selectedClipId }: { selectedClipId: string | null }) {
  const { draft, updateClip } = useCreation();
  const clip = draft.clips.find((c) => c.id === selectedClipId);

  if (!clip) {
    return <p className="px-4 py-6 text-center text-sm text-white/50">Select a clip on the timeline to apply a filter.</p>;
  }

  return (
    <div className="px-4 py-3">
      <p className="mb-3 text-sm font-semibold text-white">Filters</p>
      <div className="flex gap-3 overflow-x-auto no-scrollbar">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => updateClip(clip.id, { filterId: f.id })}
            aria-pressed={clip.filterId === f.id}
            className="flex shrink-0 flex-col items-center gap-1.5"
          >
            <span
              className={cn(
                "h-14 w-14 rounded-lg bg-gradient-to-br from-lime-300 via-orange-400 to-fuchsia-500",
                clip.filterId === f.id ? "ring-2 ring-accent" : "ring-1 ring-white/15",
              )}
              style={{ filter: filterPresetCss(f.id) || undefined }}
            />
            <span className={cn("text-[11px] font-medium", clip.filterId === f.id ? "text-accent" : "text-white/70")}>
              {f.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
