import Link from "next/link";
import Image from "next/image";
import { Check, X, Clock } from "lucide-react";
import { usersById } from "@/lib/mock-data";
import { mediaAssets } from "@/lib/media";
import { didUserWin, formatCountdown, getEffectiveStatus } from "@/lib/interactive-engine";
import { useInteractive } from "@/lib/interactive-context";
import { cn } from "@/lib/utils";
import { getSeededMediaClass } from "@/lib/media-treatment";
import type { InteractivePost } from "@/lib/types";
import { InteractiveBadge } from "./InteractiveBadge";

export function PendingResultCard({ post }: { post: InteractivePost }) {
  const { participation } = useInteractive();
  const author = usersById[post.authorId];
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;
  const status = getEffectiveStatus(post);
  const won = didUserWin(post, participation);

  if (!author) return null;

  return (
    <Link
      href={`/profile/${author.username}`}
      className="flex gap-3 rounded-lg border border-border bg-surface p-3 hover:border-border-strong"
    >
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-black">
        {asset ? (
          <Image src={asset.poster} alt="" fill sizes="64px" className="object-cover" />
        ) : (
          <div className={cn("h-full w-full", getSeededMediaClass(post.id), post.gradient)} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <InteractiveBadge format={post.format} className="px-2 py-0.5 text-[10px]" />
          {status === "resolved" &&
            won !== null &&
            (won ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                <Check size={12} /> You called it
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
                <X size={12} /> Not this time
              </span>
            ))}
        </div>
        <p className="truncate text-sm font-medium text-fg">{post.prompt}</p>
        <p className="mt-0.5 text-xs text-fg-subtle">
          {author.displayName} · {status === "resolved" ? "Resolved" : formatCountdown(post.closesAt)}
        </p>
        {status === "resolved" && post.resultSummary && (
          <p className="mt-1 line-clamp-2 text-xs text-fg-muted">{post.resultSummary}</p>
        )}
      </div>
      {status !== "resolved" && <Clock size={16} className="shrink-0 self-center text-fg-subtle" />}
    </Link>
  );
}
