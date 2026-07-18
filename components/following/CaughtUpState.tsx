import Link from "next/link";
import { Check, Bookmark, Compass, Users, SlidersHorizontal } from "lucide-react";

export function CaughtUpState({ onOpenPreferences }: { onOpenPreferences: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent/10 text-accent">
        <Check size={24} />
      </div>
      <h2 className="mb-1 text-lg font-bold text-fg">You&apos;re caught up with everyone you follow.</h2>
      <p className="mb-6 max-w-xs text-sm text-fg-muted">
        No recommendations here — check back later for more from the people you follow.
      </p>
      <div className="grid w-full max-w-sm grid-cols-2 gap-2">
        <Link
          href="/profile/you"
          className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 text-xs font-semibold text-fg-muted hover:border-border-strong hover:text-fg"
        >
          <Bookmark size={16} />
          Saved posts
        </Link>
        <Link
          href="/discover"
          className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 text-xs font-semibold text-fg-muted hover:border-border-strong hover:text-fg"
        >
          <Compass size={16} />
          Open Discover
        </Link>
        <Link
          href="/discover"
          className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 text-xs font-semibold text-fg-muted hover:border-border-strong hover:text-fg"
        >
          <Users size={16} />
          View communities
        </Link>
        <button
          type="button"
          onClick={onOpenPreferences}
          className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 text-xs font-semibold text-fg-muted hover:border-border-strong hover:text-fg"
        >
          <SlidersHorizontal size={16} />
          Following preferences
        </button>
      </div>
    </div>
  );
}
