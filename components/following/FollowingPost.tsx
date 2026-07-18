"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Star, MoreHorizontal } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { CommentSheet } from "@/components/post/CommentSheet";
import { cn, timeAgo } from "@/lib/utils";
import type { FollowingPreferences, Post, User } from "@/lib/types";
import { FollowingPostMedia } from "./FollowingPostMedia";
import { FollowingPostBody } from "./FollowingPostBody";

interface FollowingPostProps {
  post: Post;
  author: User;
  autoplayPreference: FollowingPreferences["autoplayPreference"];
  isNew: boolean;
  onView?: (postId: string) => void;
  className?: string;
}

export function FollowingPost({ post, author, autoplayPreference, isNew, onView, className }: FollowingPostProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !onView) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) onView(post.id);
      },
      { threshold: [0.5] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onView, post.id]);

  return (
    <article ref={rootRef} className={cn("border-b border-border pb-4", className)}>
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <Link href={`/profile/${author.username}`} className="shrink-0">
          <Avatar user={author} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Link href={`/profile/${author.username}`} className="truncate text-sm font-semibold text-fg hover:underline">
              {author.displayName}
            </Link>
            {author.isVerified && <BadgeCheck size={14} className="shrink-0 text-accent" />}
            {author.isCloseFriend && <Star size={12} className="shrink-0 fill-accent text-accent" />}
            {isNew && <span aria-label="New post" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
          </div>
          <p className="text-xs text-fg-subtle">
            {timeAgo(post.createdAt)} ago{post.location ? ` · ${post.location}` : ""}
          </p>
        </div>
        <button type="button" aria-label="More options" className="p-1 text-fg-subtle hover:text-fg">
          <MoreHorizontal size={18} />
        </button>
      </div>

      <FollowingPostMedia post={post} autoplayPreference={autoplayPreference} />
      <FollowingPostBody post={post} author={author} onOpenComments={() => setCommentsOpen(true)} />

      <CommentSheet post={post} open={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </article>
  );
}
