"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart, MessageCircle, Bookmark, Share2 } from "lucide-react";
import { formatCount } from "@/lib/utils";
import type { Post, User } from "@/lib/types";

export function FollowingPostBody({
  post,
  author,
  onOpenComments,
}: {
  post: Post;
  author: User;
  onOpenComments: () => void;
}) {
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.saved);

  return (
    <div className="px-4 pt-3">
      {post.format !== "text" && (
        <p className="text-sm leading-relaxed text-fg">
          <Link href={`/profile/${author.username}`} className="mr-1.5 font-semibold hover:underline">
            {author.username}
          </Link>
          {post.caption}
        </p>
      )}

      {post.tags.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-x-2">
          {post.tags.map((tag) => (
            <span key={tag} className="text-xs text-accent">
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-5">
        <button
          type="button"
          onClick={() => {
            setLiked((v) => !v);
            setLikeCount((c) => (liked ? c - 1 : c + 1));
          }}
          aria-pressed={liked}
          aria-label={liked ? "Unlike post" : "Like post"}
          className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <Heart size={20} className={liked ? "fill-danger text-danger" : "text-fg-muted"} />
          <span className={liked ? "text-danger" : ""}>{formatCount(likeCount)}</span>
        </button>
        <button
          type="button"
          onClick={onOpenComments}
          aria-label="View comments"
          className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <MessageCircle size={19} />
          <span>{formatCount(post.commentCount)}</span>
        </button>
        <button type="button" aria-label="Share post" className="flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <Share2 size={18} />
          <span>{formatCount(post.shareCount)}</span>
        </button>
        <button
          type="button"
          onClick={() => setSaved((v) => !v)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved" : "Save post"}
          className="ml-auto text-fg-muted hover:text-fg"
        >
          <Bookmark size={18} className={saved ? "fill-accent text-accent" : ""} />
        </button>
      </div>
    </div>
  );
}
