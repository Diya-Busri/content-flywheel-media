"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  BadgeCheck,
  MapPin,
  Sparkles,
  MoreHorizontal,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Chip";
import { usersById } from "@/lib/mock-data";
import { cn, formatCount, timeAgo } from "@/lib/utils";
import type { Post } from "@/lib/types";
import { PostMedia } from "./PostMedia";
import { CommentSheet } from "./CommentSheet";

export function PostCard({ post, className }: { post: Post; className?: string }) {
  const author = usersById[post.authorId];
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.saved);
  const [following, setFollowing] = useState(author?.isFollowing ?? false);
  const [commentsOpen, setCommentsOpen] = useState(false);

  if (!author) return null;

  return (
    <article className={cn("border-b border-border py-4 px-4", className)}>
      <div className="flex items-center gap-3 mb-3">
        <Link href={`/profile/${author.username}`} className="shrink-0">
          <Avatar user={author} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <Link
              href={`/profile/${author.username}`}
              className="font-semibold text-sm text-fg truncate hover:underline"
            >
              {author.displayName}
            </Link>
            {author.isVerified && <BadgeCheck size={15} className="text-accent shrink-0" />}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <span>{timeAgo(post.createdAt)} ago</span>
            {post.location && (
              <>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MapPin size={11} /> {post.location}
                </span>
              </>
            )}
          </div>
        </div>
        {!following && author.id !== "u-current" && (
          <button
            onClick={() => setFollowing(true)}
            className="text-xs font-semibold text-accent px-3 py-1.5 rounded-full border border-accent/40 hover:bg-accent/10 transition-colors"
          >
            Follow
          </button>
        )}
        <button aria-label="More options" className="text-fg-subtle hover:text-fg p-1">
          <MoreHorizontal size={18} />
        </button>
      </div>

      {(post.isAiGenerated || post.isShopping) && (
        <div className="flex gap-1.5 mb-2">
          {post.isAiGenerated && (
            <Badge className="text-info border-info/30">
              <Sparkles size={11} /> AI-generated
            </Badge>
          )}
          {post.isShopping && <Badge>Shop</Badge>}
        </div>
      )}

      <PostMedia post={post} />

      {post.format !== "text" && (
        <p className="text-sm text-fg mt-3 leading-relaxed">
          <Link href={`/profile/${author.username}`} className="font-semibold hover:underline">
            {author.username}
          </Link>{" "}
          {post.caption}
        </p>
      )}

      {post.tags.length > 0 && (
        <div className="flex flex-wrap gap-x-2 mt-1.5">
          {post.tags.map((tag) => (
            <span key={tag} className="text-xs text-accent">
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-5 mt-3">
        <button
          onClick={() => {
            setLiked((v) => !v);
            setLikeCount((c) => (liked ? c - 1 : c + 1));
          }}
          aria-pressed={liked}
          aria-label={liked ? "Unlike post" : "Like post"}
          className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg group"
        >
          <Heart
            size={21}
            className={cn(
              "transition-transform group-active:scale-90",
              liked ? "fill-danger text-danger" : "text-fg-muted",
            )}
          />
          <span className={liked ? "text-danger" : ""}>{formatCount(likeCount)}</span>
        </button>
        <button
          onClick={() => setCommentsOpen(true)}
          aria-label="View comments"
          className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <MessageCircle size={20} />
          <span>{formatCount(post.commentCount)}</span>
        </button>
        <button
          aria-label="Share post"
          className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <Share2 size={19} />
          <span>{formatCount(post.shareCount)}</span>
        </button>
        <button
          onClick={() => setSaved((v) => !v)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved" : "Save post"}
          className="ml-auto flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <Bookmark size={19} className={saved ? "fill-accent text-accent" : ""} />
        </button>
      </div>

      <CommentSheet post={post} open={commentsOpen} onClose={() => setCommentsOpen(false)} />
    </article>
  );
}
