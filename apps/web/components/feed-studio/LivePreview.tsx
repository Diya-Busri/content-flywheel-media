import Link from "next/link";
import { BadgeCheck, Sparkles, ShoppingBag } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { posts, usersById } from "@/lib/mock-data";
import { rankPosts, summarizeFeedShift } from "@/lib/feed-engine";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { FeedStudioSettings } from "@/lib/types";

export function LivePreview({ settings }: { settings: FeedStudioSettings }) {
  const ranked = rankPosts(posts, settings).slice(0, 6);
  const notes = summarizeFeedShift(settings);

  return (
    <div className="rounded-lg border border-border bg-surface p-4 sticky top-20">
      <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle mb-3">
        Live feed preview
      </p>
      <div className="flex flex-col gap-2 mb-4">
        {ranked.map((post, idx) => {
          const author = usersById[post.authorId];
          if (!author) return null;
          return (
            <div
              key={post.id}
              className="flex items-center gap-3 rounded-sm px-2 py-2 hover:bg-surface-2 transition-colors"
            >
              <span className="text-xs font-mono text-fg-subtle w-4 shrink-0">{idx + 1}</span>
              <Avatar user={author} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold text-fg truncate">{author.displayName}</span>
                  {author.isVerified && <BadgeCheck size={12} className="text-accent shrink-0" />}
                </div>
                <p className="text-xs text-fg-subtle truncate">{post.caption}</p>
              </div>
              <div
                className={cn(
                  "h-8 w-8 rounded-sm shrink-0 flex items-center justify-center",
                  getSeededMediaClass(post.id),
                  post.gradient,
                )}
              >
                {post.isAiGenerated && <Sparkles size={12} className="text-black/60" />}
                {post.isShopping && <ShoppingBag size={12} className="text-black/60" />}
              </div>
            </div>
          );
        })}
        {ranked.length === 0 && (
          <p className="text-sm text-fg-subtle py-6 text-center">
            Nothing matches these settings. Try loosening a filter.
          </p>
        )}
      </div>
      <div className="border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle mb-2">
          What this means
        </p>
        <ul className="flex flex-col gap-1.5">
          {notes.map((note) => (
            <li key={note} className="text-xs text-fg-muted flex items-start gap-1.5">
              <span className="text-accent mt-0.5" aria-hidden>
                ●
              </span>
              {note}
            </li>
          ))}
        </ul>
      </div>
      <Link
        href="/feed"
        className="mt-4 inline-flex w-full items-center justify-center rounded-full border border-border-strong py-2 text-xs font-semibold text-fg hover:bg-surface-2"
      >
        Open full feed
      </Link>
    </div>
  );
}
