"use client";

import { useState } from "react";
import { ArrowUp, Check } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { usersById } from "@/lib/mock-data";
import { getEffectiveStatus } from "@/lib/interactive-engine";
import { cn, formatCount } from "@/lib/utils";
import type { InteractivePost } from "@/lib/types";

interface ContinuePanelProps {
  post: InteractivePost;
  submittedId?: string;
  supportedIds: string[];
  onSubmit: (text: string) => void;
  onSupport: (submissionId: string) => void;
}

export function ContinuePanel({ post, submittedId, supportedIds, onSubmit, onSupport }: ContinuePanelProps) {
  const [draft, setDraft] = useState("");
  const status = getEffectiveStatus(post);
  const submissions = [...(post.submissions ?? [])].sort((a, b) => b.supportCount - a.supportCount);
  const selected = submissions.find((s) => s.isSelected);

  if (status === "resolved" && selected) {
    const author = usersById[selected.authorId];
    return (
      <div className="rounded-lg border border-accent/50 bg-accent/15 p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-accent">
          <Check size={13} /> Selected continuation
        </div>
        <p className="text-sm text-white">{selected.text}</p>
        {author && (
          <p className="mt-1.5 text-xs text-white/70">
            by {author.displayName}
            {selected.authorId === "u-current" ? " (you!)" : ""}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex max-h-40 flex-col gap-2 overflow-y-auto no-scrollbar">
        {submissions.slice(0, 4).map((s) => {
          const author = usersById[s.authorId];
          const supported = supportedIds.includes(s.id);
          return (
            <div key={s.id} className="flex items-start gap-2 rounded-lg border border-white/20 p-2.5">
              {author && <Avatar user={author} size="xs" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white/90">{s.text}</p>
                {author && <p className="mt-0.5 text-[11px] text-white/50">{author.displayName}</p>}
              </div>
              <button
                type="button"
                onClick={() => onSupport(s.id)}
                disabled={status !== "open"}
                aria-pressed={supported}
                aria-label={supported ? "Remove support" : "Support this idea"}
                className={cn(
                  "flex shrink-0 flex-col items-center gap-0.5 rounded-md px-2 py-1",
                  supported ? "text-accent" : "text-white/70",
                )}
              >
                <ArrowUp size={14} className={supported ? "fill-accent" : ""} />
                <span className="text-[10px] font-semibold">{formatCount(s.supportCount)}</span>
              </button>
            </div>
          );
        })}
      </div>

      {status === "open" && !submittedId && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(draft);
            setDraft("");
          }}
          className="flex items-center gap-2"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Submit your idea..."
            aria-label="Submit your continuation idea"
            className="flex-1 rounded-full border border-white/25 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-full bg-accent px-3 py-2 text-xs font-bold text-accent-foreground disabled:opacity-40"
          >
            Post
          </button>
        </form>
      )}
      {submittedId && status !== "resolved" && (
        <p className="text-xs text-accent">Your idea is in — the creator will pick their favorite.</p>
      )}
      {status === "closed" && (
        <p className="text-xs italic text-white/60">Submissions closed — waiting on the creator&apos;s pick.</p>
      )}
    </div>
  );
}
