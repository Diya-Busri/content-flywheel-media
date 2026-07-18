"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Heart, MessageCircle, Bookmark, Share2, MoreHorizontal } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { formatCount } from "@/lib/utils";
import type { Engageable, User } from "@/lib/types";

interface EngagementRailProps {
  post: Engageable;
  author: User;
  onOpenComments: () => void;
}

export function EngagementRail({ post, author, onOpenComments }: EngagementRailProps) {
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.saved);

  return (
    <div className="absolute right-2 md:right-4 bottom-24 md:bottom-10 z-10 flex flex-col items-center gap-4">
      <Link
        href={`/profile/${author.username}`}
        aria-label={`Open ${author.displayName}'s profile`}
        className="relative mb-1"
      >
        <Avatar user={author} size="md" className="ring-2 ring-white" />
        <span
          aria-hidden
          className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-foreground"
        >
          +
        </span>
      </Link>

      <RailButton
        icon={<Heart size={25} className={liked ? "fill-danger text-danger" : "text-white"} />}
        label={formatCount(likeCount)}
        pressed={liked}
        ariaLabel={liked ? "Unlike post" : "Like post"}
        onClick={() => {
          setLiked((v) => !v);
          setLikeCount((c) => (liked ? c - 1 : c + 1));
        }}
      />
      <RailButton
        icon={<MessageCircle size={24} className="text-white" />}
        label={formatCount(post.commentCount)}
        ariaLabel="View comments"
        onClick={onOpenComments}
      />
      <RailButton
        icon={<Bookmark size={23} className={saved ? "fill-accent text-accent" : "text-white"} />}
        label={formatCount(post.saveCount)}
        pressed={saved}
        ariaLabel={saved ? "Remove from saved" : "Save post"}
        onClick={() => setSaved((v) => !v)}
      />
      <RailButton
        icon={<Share2 size={23} className="text-white" />}
        label={formatCount(post.shareCount)}
        ariaLabel="Share post"
      />
      <RailButton icon={<MoreHorizontal size={21} className="text-white" />} ariaLabel="More options" />
    </div>
  );
}

function RailButton({
  icon,
  label,
  onClick,
  ariaLabel,
  pressed,
}: {
  icon: ReactNode;
  label?: string;
  onClick?: () => void;
  ariaLabel: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={ariaLabel}
      className="flex min-w-11 flex-col items-center gap-1"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 backdrop-blur transition-transform active:scale-90">
        {icon}
      </span>
      {label && <span className="text-[11px] font-semibold text-white drop-shadow-sm">{label}</span>}
    </button>
  );
}
