import { SlidersHorizontal } from "lucide-react";
import { FollowingModeSwitcher, type FollowingMode } from "./FollowingModeSwitcher";
import type { CatchUpSummary } from "@/lib/following-engine";

interface CatchUpHeaderProps {
  summary: CatchUpSummary;
  mode: FollowingMode;
  onModeChange: (mode: FollowingMode) => void;
  hasContinuePoint: boolean;
  onOpenPreferences: () => void;
}

export function CatchUpHeader({ summary, mode, onModeChange, hasContinuePoint, onOpenPreferences }: CatchUpHeaderProps) {
  const summaryText =
    summary.newPostCount > 0
      ? `${summary.newPostCount} new post${summary.newPostCount === 1 ? "" : "s"} from ${summary.newPeopleCount} ${summary.newPeopleCount === 1 ? "person" : "people"} since your last visit.`
      : "You're all caught up.";

  return (
    <div className="sticky top-0 z-20 border-b border-border bg-bg/95 px-4 pb-3 pt-4 backdrop-blur">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-fg">Following</h1>
          <p className="mt-0.5 text-sm text-fg-muted">{summaryText}</p>
        </div>
        <button
          type="button"
          onClick={onOpenPreferences}
          aria-label="Following preferences"
          className="shrink-0 rounded-full p-2 text-fg-muted hover:bg-surface-2 hover:text-fg"
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>
      <FollowingModeSwitcher value={mode} onChange={onModeChange} hasContinuePoint={hasContinuePoint} />
    </div>
  );
}
