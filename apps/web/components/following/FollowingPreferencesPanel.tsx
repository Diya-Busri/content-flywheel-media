"use client";

import { useEffect } from "react";
import { X, RotateCcw, VolumeX } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Toggle, SegmentedControl } from "@/components/ui/Toggle";
import { Slider } from "@/components/ui/Slider";
import { Button } from "@/components/ui/Button";
import { useFollowing } from "@/lib/following-context";
import type { User } from "@/lib/types";

interface FollowingPreferencesPanelProps {
  open: boolean;
  onClose: () => void;
  followedAuthors: User[];
}

export function FollowingPreferencesPanel({ open, onClose, followedAuthors }: FollowingPreferencesPanelProps) {
  const { preferences, updatePreferences, toggleMuted, resetPreferences } = useFollowing();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center">
      <button aria-label="Close" className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative flex max-h-[85vh] w-full flex-col rounded-t-lg border-t border-border bg-bg-elevated md:max-h-[80vh] md:w-full md:max-w-md md:rounded-lg md:border">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold">Following preferences</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-fg-subtle hover:text-fg">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-fg">Close friends priority</p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Surface close friends first during Quick Catch Up.
              </p>
            </div>
            <Toggle
              checked={preferences.closeFriendsPriority}
              onChange={(v) => updatePreferences({ closeFriendsPriority: v })}
              label="Close friends priority"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-fg">Creator grouping</p>
              <p className="mt-0.5 text-xs text-fg-muted">
                Group multiple updates from one creator into a single stack.
              </p>
            </div>
            <Toggle
              checked={preferences.creatorGrouping}
              onChange={(v) => updatePreferences({ creatorGrouping: v })}
              label="Creator grouping"
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-fg">Autoplay preference</p>
            <SegmentedControl
              label="Autoplay preference"
              value={preferences.autoplayPreference}
              onChange={(v) => updatePreferences({ autoplayPreference: v })}
              options={[
                { value: "tap", label: "Tap to play" },
                { value: "always", label: "Autoplay" },
                { value: "wifi", label: "Wi-Fi only" },
              ]}
            />
            {preferences.autoplayPreference === "wifi" && (
              <p className="mt-2 text-xs text-fg-subtle">
                Connection type can&apos;t be detected in this prototype — Wi-Fi only behaves like
                Autoplay here.
              </p>
            )}
          </div>

          <Slider
            label="Max posts per creator in Quick Catch Up"
            value={preferences.maxPostsPerCreatorQuickCatchUp}
            onChange={(v) => updatePreferences({ maxPostsPerCreatorQuickCatchUp: v })}
            min={1}
            max={5}
            step={1}
            leftLabel="1 post"
            rightLabel="5 posts"
          />

          <div>
            <p className="mb-2 text-sm font-semibold text-fg">Muted accounts</p>
            <p className="mb-3 text-xs text-fg-muted">
              Muted accounts stay followed but their posts won&apos;t appear in Following.
            </p>
            <div className="flex flex-col gap-2">
              {followedAuthors.map((author) => {
                const muted = preferences.mutedAccountIds.includes(author.id);
                return (
                  <div
                    key={author.id}
                    className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2.5"
                  >
                    <Avatar user={author} size="sm" />
                    <span className="flex-1 truncate text-sm text-fg">{author.displayName}</span>
                    <Button
                      size="sm"
                      variant={muted ? "secondary" : "outline"}
                      onClick={() => toggleMuted(author.id)}
                    >
                      <VolumeX size={13} />
                      {muted ? "Muted" : "Mute"}
                    </Button>
                  </div>
                );
              })}
              {followedAuthors.length === 0 && (
                <p className="text-xs text-fg-subtle">You&apos;re not following anyone yet.</p>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-border px-5 py-4">
          <Button variant="outline" size="sm" onClick={resetPreferences}>
            <RotateCcw size={14} /> Reset to defaults
          </Button>
        </div>
      </div>
    </div>
  );
}
