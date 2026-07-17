import { cn } from "@/lib/utils";
import type { FeedStudioPreset } from "@/lib/types";

export function PresetCard({
  preset,
  onApply,
}: {
  preset: FeedStudioPreset;
  onApply: () => void;
}) {
  return (
    <button
      onClick={onApply}
      className={cn(
        "shrink-0 w-56 text-left rounded-md border border-border bg-surface p-4 hover:border-accent/60 hover:bg-surface-2 transition-colors duration-150",
      )}
    >
      <p className="font-semibold text-sm text-fg mb-1">{preset.name}</p>
      <p className="text-xs text-fg-muted leading-relaxed">{preset.description}</p>
    </button>
  );
}
