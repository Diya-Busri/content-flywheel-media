"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Sparkles, MapPin } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { mediaAssets } from "@/lib/media";
import type { Post, User } from "@/lib/types";

interface PostOverlayProps {
  post: Post;
  author: User;
  reasons: string[];
  onOpenReason: () => void;
}

export function PostOverlay({ post, author, reasons, onOpenReason }: PostOverlayProps) {
  const [following, setFollowing] = useState(author.isFollowing);
  const asset = post.mediaAsset ? mediaAssets[post.mediaAsset] : null;

  return (
    <div className="absolute left-0 right-16 bottom-24 md:bottom-10 z-10 flex flex-col gap-2.5 px-4 md:px-6 text-white">
      <div className="flex items-center gap-2">
        <Link href={`/profile/${author.username}`} className="shrink-0">
          <Avatar user={author} size="sm" className="ring-2 ring-white/70" />
        </Link>
        <Link href={`/profile/${author.username}`} className="text-sm font-semibold drop-shadow-sm">
          {author.displayName}
        </Link>
        {author.isVerified && <BadgeCheck size={14} className="shrink-0 text-accent" />}
        {!following && author.id !== "u-current" && (
          <button
            type="button"
            onClick={() => setFollowing(true)}
            className="ml-1 rounded-full border border-white/70 px-3 py-1 text-xs font-semibold hover:bg-white/10"
          >
            Follow
          </button>
        )}
      </div>

      {post.isAiGenerated && (
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur">
          <Sparkles size={11} /> AI-generated
        </span>
      )}

      <p className="max-w-xs text-sm leading-snug drop-shadow-sm line-clamp-3 md:max-w-sm">{post.caption}</p>

      {post.tags.length > 0 && (
        <div className="flex flex-wrap gap-x-2">
          {post.tags.map((tag) => (
            <span key={tag} className="text-xs text-white/80">
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1 text-xs text-white/70">
        {post.location && (
          <span className="mr-2 inline-flex items-center gap-1">
            <MapPin size={11} /> {post.location}
          </span>
        )}
        {asset && <span className="mr-2">{asset.label} · Original audio</span>}
      </div>

      <button
        type="button"
        onClick={onOpenReason}
        className="w-fit max-w-full truncate rounded-full bg-black/35 px-3 py-1.5 text-xs font-medium text-white/90 backdrop-blur hover:bg-black/50"
      >
        Shown because: {reasons.join(" · ")}
      </button>
    </div>
  );
}
